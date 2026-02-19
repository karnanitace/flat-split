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

const GEMINI_PROMPT = `You are a German supermarket receipt parser. Analyze this receipt image and extract the purchased items.

IMPORTANT RULES:
- Only extract PURCHASED ITEMS (food, drinks, household products, etc.)
- Do NOT include: Summe, Total, Kartenzahlung, Rückgeld, Steuer/MwSt, Brutto, Netto, Pfand, or any payment/tax/terminal information
- Prices in German format use comma as decimal separator (e.g., "1,29" means 1.29)
- Some items have a tax category letter (A or B) after the price — ignore that
- If an item has a quantity prefix like "2 x Milch", extract quantity=2
- The store name is usually at the top (e.g., Kaufland, Aldi, Netto, Lidl, REWE, Edeka, Penny)

Respond with ONLY valid JSON in this exact format, nothing else:
{
  "storeName": "Store Name or null",
  "date": "DD.MM.YYYY or null",
  "items": [
    {"name": "Item Name", "price": 1.29, "quantity": 1}
  ],
  "total": 4.72
}

CRITICAL: "price" must be a number with dot as decimal (not comma). "total" is the Summe/Total from the receipt.`;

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

        // Validate file size (max 10MB)
        if (file.size > 10 * 1024 * 1024) {
            return { data: null, receiptUrl: null, error: 'Image must be smaller than 10MB' };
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

        // Upload to Supabase Storage
        const fileName = `${user.id}/${Date.now()}-${file.name}`;
        const { data: uploadData, error: uploadError } = await supabase.storage
            .from('receipts')
            .upload(fileName, file);

        let receiptUrl: string | null = null;
        if (!uploadError && uploadData) {
            const { data: urlData } = supabase.storage
                .from('receipts')
                .getPublicUrl(uploadData.path);
            receiptUrl = urlData.publicUrl;
        }

        // Convert file to base64 for Gemini
        const arrayBuffer = await file.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString('base64');

        // Call Gemini REST API directly (matches working curl format)
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`;

        // Call Gemini with retry for rate limits (429)
        const maxRetries = 3;
        let response: Response | null = null;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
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
                }),
            });

            if (response.status === 429 && attempt < maxRetries) {
                // Rate limited — wait and retry
                const waitMs = (attempt + 1) * 3000; // 3s, 6s, 9s
                console.log(`Gemini rate limited, retrying in ${waitMs / 1000}s (attempt ${attempt + 1}/${maxRetries})...`);
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
            }

            break;
        }

        if (!response || !response.ok) {
            const errorBody = response ? await response.text() : 'No response';
            console.error('Gemini API error:', response?.status, errorBody);
            return {
                data: null,
                receiptUrl,
                error: `AI service error (${response?.status || 'unknown'}). Please wait a moment and try again.`,
            };
        }

        const geminiResult = await response.json();

        // Extract the text response
        const responseText =
            geminiResult?.candidates?.[0]?.content?.parts?.[0]?.text || '';

        if (!responseText) {
            console.error('Gemini empty response:', JSON.stringify(geminiResult));
            return {
                data: null,
                receiptUrl,
                error: 'Could not analyze the receipt. Please try a clearer image.',
            };
        }

        // Extract JSON from response (Gemini sometimes wraps in ```json ... ```)
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.error('Gemini response (no JSON found):', responseText);
            return {
                data: null,
                receiptUrl,
                error: 'Could not parse the receipt. Please try a clearer image.',
            };
        }

        const parsed = JSON.parse(jsonMatch[0]);

        // Build the ParsedReceipt
        const items: ParsedItem[] = (parsed.items || []).map((item: any) => ({
            name: String(item.name || ''),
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

        if (items.length === 0) {
            return {
                data: receipt,
                receiptUrl,
                error: 'No items could be extracted. The receipt may be blurry or in an unsupported format.',
            };
        }

        return { data: receipt, receiptUrl, error: null };
    } catch (err: any) {
        console.error('Receipt processing error:', err);
        return {
            data: null,
            receiptUrl: null,
            error: `Failed to process receipt: ${err.message || 'Unknown error'}`,
        };
    }
}
