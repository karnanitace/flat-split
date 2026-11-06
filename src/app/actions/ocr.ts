'use server';

import { createClient } from '@/lib/supabase/server';
import { normalizeLines, reconcileReceipt, type ParsedItem } from '@/lib/receiptSplit';

export interface ParsedReceipt {
    storeName: string | null;
    date: string | null;
    items: ParsedItem[];
    /** Products and deposits, before refunds and coupons come off. */
    subtotal: number | null;
    /** What the payer was actually charged. */
    total: number | null;
    rawText: string;
}

const GEMINI_PROMPT = `You are an expert receipt OCR parser, specializing in German supermarket receipts. Analyze this receipt image carefully and list every line that changes the amount paid.

LINE KINDS:
- "item": a purchased product.
- "deposit": Pfand charged on a bottle or can, e.g. "Pfandartikel", "Pfand 0,25", "Einweg", "Mehrweg", "Flaschenpfand", "Dosenpfand". Always positive.
- "refund": bottles returned or a Pfand voucher redeemed, e.g. "Leergut", "Pfandbon", "Pfand-Gutschein", "Flaschenbon". Always negative. Include it even if it is printed below Summe or as a payment method.
- "discount": a coupon or price reduction, e.g. "Rabatt", "Coupon", "Gutschein", "Preisvorteil", "Mitarbeiterrabatt". Always negative.

INSTRUCTIONS:
1. EXCLUDE: Summe, Total, Gesamt, Kartenzahlung, EC, Gegeben, Bargeld, Rückgeld, Steuer, MwSt, Brutto, Netto, card numbers, terminal info, TSE data, loyalty points.
2. Parse German price format: comma is the decimal separator (e.g. "1,29" → 1.29).
3. Tax markers after a price are NOT part of it: letters (A, B) or a rate column (7, 19). "3,99 7" means 3.99.
4. "lineTotal" is the amount printed at the right of the line, for all pieces together.
5. Multi-piece lines put the count on the next line, or before the name. "Wai Wai nudel 4,74" then "6 st x 0,79 EUR/st" → lineTotal=4.74, quantity=6, detail="6 × 0,79". "Buttercroissant" then "3 * 0,49 1,47" → lineTotal=1.47, quantity=3, detail="3 × 0,49". Do the same for deposits: "Pfandartikel 2 * 0,25 0,50" → lineTotal=0.50, quantity=2.
6. Weighed goods are ONE line: "Chilli 0,94" then "0,118 kg x 7,99 EUR/kg" → lineTotal=0.94, quantity=1, detail="0,118 kg × 7,99 €/kg". Never use the weight as the quantity.
7. Identical products on separate lines stay separate lines.
8. "appliesTo": for a deposit, the 0-based index in "items" of the drink it belongs to, usually the line just above. For a discount on one product, that product's index. Use null if it applies to the whole receipt or you can't tell.
9. The store name is usually at the very top of the receipt.
10. The date is usually in DD.MM.YYYY or DD.MM.YY format.

Known German stores: Kaufland, Aldi, Aldi Süd, Aldi Nord, Netto, Lidl, REWE, Edeka, Penny, Rossmann, dm, Müller, Norma, Real, Globus, Tegut, Famila, Combi, Hit, Nah&Gut

RESPOND WITH ONLY VALID JSON (no markdown, no explanation):
{
  "storeName": "Store Name or null",
  "date": "DD.MM.YYYY or null",
  "items": [
    {"name": "Product Name", "kind": "item", "lineTotal": 1.98, "quantity": 2, "detail": "2 × 0,99", "appliesTo": null}
  ],
  "total": 12.50
}

CRITICAL RULES:
- "lineTotal" MUST be a number with DOT as decimal (1.29 not 1,29)
- "total" is the amount actually charged, after every coupon and voucher
- "quantity" is a whole number and defaults to 1
- "detail" is null unless the receipt shows a calculation
- If the image is blurry or unreadable, return {"storeName": null, "date": null, "items": [], "total": null}`;

/**
 * Process a receipt image using Google Gemini Vision AI (REST API).
 */
export async function processReceipt(formData: FormData): Promise<{
    data: ParsedReceipt | null;
    receiptUrl: string | null;
    error: string | null;
}> {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return { data: null, receiptUrl: null, error: 'Not authenticated' };
        }

        const file = formData.get('receipt') as File;
        if (!file) {
            return { data: null, receiptUrl: null, error: 'No file provided' };
        }

        // Validate file type
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(file.type)) {
            return { data: null, receiptUrl: null, error: 'Please upload a JPG, PNG, or WebP image' };
        }

        // Validate file size (max 15MB after client compression)
        if (file.size > 15 * 1024 * 1024) {
            return { data: null, receiptUrl: null, error: 'Image must be smaller than 15MB' };
        }

        // Check for Gemini API key
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return {
                data: null,
                receiptUrl: null,
                error: 'Gemini API key not configured. Add GEMINI_API_KEY to your .env.local file.',
            };
        }

        // Demo accounts are public, so their scans are capped to protect the Gemini quota.
        // Fails closed: if this can't be checked, no paid call is made.
        const { data: scanAllowed, error: scanLimitError } = await supabase.rpc('claim_scan');

        if (scanLimitError) {
            console.error('[OCR] Scan limit check failed:', scanLimitError);
            return { data: null, receiptUrl: null, error: 'Could not start the scan. Please try again.' };
        }

        if (!scanAllowed) {
            return {
                data: null,
                receiptUrl: null,
                error: 'This demo account has used its 2 scans for today. Create a free account to keep scanning.',
            };
        }

        // Upload to Supabase Storage (fire and forget — don't block scanning)
        let receiptUrl: string | null = null;
        const fileName = `${user.id}/${Date.now()}-${file.name}`;
        const uploadPromise = supabase.storage
            .from('receipts')
            .upload(fileName, file)
            .then(({ data: uploadData, error: uploadError }) => {
                if (!uploadError && uploadData) {
                    const { data: urlData } = supabase.storage
                        .from('receipts')
                        .getPublicUrl(uploadData.path);
                    receiptUrl = urlData.publicUrl;
                }
            })
            .catch(() => { /* Storage upload is optional */ });

        // Convert file to base64 for Gemini
        const arrayBuffer = await file.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString('base64');

        console.log(`[OCR] Processing image: ${file.name}, size: ${(file.size / 1024).toFixed(0)}KB, type: ${file.type}`);

        // Call Gemini REST API
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`;

        // Retry with exponential backoff for rate limits
        const maxRetries = 3;
        let response: Response | null = null;
        let lastError = '';

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                response = await fetch(geminiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-goog-api-key': apiKey,
                    },
                    body: JSON.stringify({
                        contents: [
                            {
                                parts: [
                                    { text: GEMINI_PROMPT },
                                    {
                                        inline_data: {
                                            mime_type: file.type,
                                            data: base64,
                                        },
                                    },
                                ],
                            },
                        ],
                        generationConfig: {
                            temperature: 0.1,
                            maxOutputTokens: 8192,
                        },
                    }),
                });

                if (response.status === 429 && attempt < maxRetries) {
                    const waitMs = (attempt + 1) * 3000;
                    console.log(`[OCR] Rate limited, retrying in ${waitMs / 1000}s (attempt ${attempt + 1}/${maxRetries})...`);
                    await new Promise((r) => setTimeout(r, waitMs));
                    continue;
                }

                break;
            } catch (fetchError: any) {
                lastError = fetchError.message || 'Network error';
                console.error(`[OCR] Fetch error (attempt ${attempt + 1}):`, lastError);

                if (attempt < maxRetries) {
                    await new Promise((r) => setTimeout(r, (attempt + 1) * 2000));
                    continue;
                }
            }
        }

        // Wait for storage upload to complete
        await uploadPromise;

        if (!response) {
            return {
                data: null,
                receiptUrl,
                error: `Could not reach the AI service. ${lastError ? `Error: ${lastError}` : 'Please check your internet connection and try again.'}`,
            };
        }

        if (!response.ok) {
            const errorBody = await response.text().catch(() => 'Could not read error body');
            console.error('[OCR] Gemini API error:', response.status, errorBody);

            if (response.status === 400) {
                return {
                    data: null,
                    receiptUrl,
                    error: 'The image could not be processed. Please try a clearer photo of the receipt.',
                };
            }
            if (response.status === 429) {
                return {
                    data: null,
                    receiptUrl,
                    error: 'AI service is busy. Please wait 30 seconds and try again.',
                };
            }

            return {
                data: null,
                receiptUrl,
                error: `AI service error (${response.status}). Please try again in a moment.`,
            };
        }

        const geminiResult = await response.json();

        // Extract the text response
        const responseText =
            geminiResult?.candidates?.[0]?.content?.parts?.[0]?.text || '';

        if (!responseText) {
            console.error('[OCR] Empty response:', JSON.stringify(geminiResult).slice(0, 500));
            return {
                data: null,
                receiptUrl,
                error: 'Could not analyze the receipt. Please try a clearer image.',
            };
        }

        // Extract JSON from response (Gemini sometimes wraps in ```json ... ```)
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('[OCR] No JSON in response:', responseText.slice(0, 500));
            return {
                data: null,
                receiptUrl,
                error: 'Could not parse the receipt data. Please try a clearer image.',
            };
        }

        let parsed;
        try {
            parsed = JSON.parse(jsonMatch[0]);
        } catch (parseErr) {
            console.error('[OCR] JSON parse error:', parseErr, jsonMatch[0].slice(0, 500));
            return {
                data: null,
                receiptUrl,
                error: 'The AI returned invalid data. Please try again with a clearer image.',
            };
        }

        // Build the ParsedReceipt
        const printedTotal = parsed.total != null ? Number(parsed.total) : null;
        const { lines: items, total } = reconcileReceipt(normalizeLines(parsed.items), printedTotal);

        const subtotal = items
            .filter((item) => item.kind === 'item' || item.kind === 'deposit')
            .reduce((sum, item) => sum + item.price, 0);

        const receipt: ParsedReceipt = {
            storeName: parsed.storeName || null,
            date: parsed.date || null,
            items,
            subtotal: Math.round(subtotal * 100) / 100,
            total,
            rawText: responseText,
        };

        console.log(`[OCR] Success: ${items.length} items, store: ${receipt.storeName}, total: ${receipt.total}`);

        if (items.length === 0) {
            return {
                data: receipt,
                receiptUrl,
                error: 'No items could be extracted. The receipt may be blurry or in an unsupported format.',
            };
        }

        return { data: receipt, receiptUrl, error: null };
    } catch (err: any) {
        console.error('[OCR] Receipt processing error:', err);
        return {
            data: null,
            receiptUrl: null,
            error: `Failed to process receipt. Please try again. ${err.message?.includes('Body exceeded') ? '(Image too large — try cropping it first)' : ''}`,
        };
    }
}
