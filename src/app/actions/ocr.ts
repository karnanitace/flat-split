'use server';

import { createClient } from '@/lib/supabase/server';

export interface ParsedItem {
    name: string;
    price: number;
    quantity: number;
}

export interface ParsedReceipt {
    storeName: string | null;
    date: string | null;
    items: ParsedItem[];
    subtotal: number | null;
    total: number | null;
    rawText: string;
}

const GEMINI_PROMPT = `You are an expert receipt OCR parser, specializing in German supermarket receipts. Analyze this receipt image carefully and extract the purchased items.

INSTRUCTIONS:
1. Extract ONLY purchased product items (food, drinks, household products, pfand/deposit, etc.)
2. EXCLUDE all of the following: Summe, Total, Gesamt, Kartenzahlung, Bargeld, Rückgeld, Steuer, MwSt, Brutto, Netto, payment info, card numbers, terminal info, loyalty programs, coupons
3. Parse German price format: comma is decimal separator (e.g. "1,29" → 1.29, "12,99" → 12.99)
4. Tax category letters (A, B) after prices should be ignored
5. Handle quantity prefixes: "2 x Milch 0,99" → name="Milch", price=0.99, quantity=2
6. Handle weight-based items: "0,532 kg x 2,99 EUR/kg" → calculate the total price
7. Discount lines (e.g. "-0,50 RABATT") should be included as items with negative prices
8. The store name is usually at the very top of the receipt
9. The date is usually near the top in DD.MM.YYYY or DD.MM.YY format

Known German stores: Kaufland, Aldi, Aldi Süd, Aldi Nord, Netto, Lidl, REWE, Edeka, Penny, Rossmann, dm, Müller, Norma, Real, Globus, Tegut, Famila, Combi, Hit, Nah&Gut

RESPOND WITH ONLY VALID JSON (no markdown, no explanation):
{
  "storeName": "Store Name or null",
  "date": "DD.MM.YYYY or null",
  "items": [
    {"name": "Product Name", "price": 1.29, "quantity": 1}
  ],
  "total": 12.50
}

CRITICAL RULES:
- "price" MUST be a number with DOT as decimal (1.29 not 1,29)
- "total" is the receipt's Summe/Total (the final amount paid)
- "quantity" defaults to 1 if not specified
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
                            maxOutputTokens: 4096,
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
        const items: ParsedItem[] = (parsed.items || []).map((item: any) => ({
            name: String(item.name || '').trim(),
            price: Number(item.price) || 0,
            quantity: Number(item.quantity) || 1,
        }));

        const calculatedSubtotal = items.reduce(
            (sum, item) => sum + item.price * item.quantity,
            0
        );

        const receipt: ParsedReceipt = {
            storeName: parsed.storeName || null,
            date: parsed.date || null,
            items,
            subtotal: Math.round(calculatedSubtotal * 100) / 100,
            total: parsed.total != null ? Number(parsed.total) : Math.round(calculatedSubtotal * 100) / 100,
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
