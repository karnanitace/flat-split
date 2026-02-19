/**
 * OCR Receipt Parser for German Supermarket Receipts
 * Optimized for: Kaufland, Netto, Aldi, Lidl, REWE, Edeka, Penny, etc.
 */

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
    vat: number | null;
    total: number | null;
    rawText: string;
}

// Known German supermarket names
const STORE_PATTERNS = [
    { pattern: /netto/i, name: 'Netto Marken-Discount' },
    { pattern: /aldi/i, name: 'Aldi' },
    { pattern: /lidl/i, name: 'Lidl' },
    { pattern: /kaufland/i, name: 'Kaufland' },
    { pattern: /rewe/i, name: 'REWE' },
    { pattern: /edeka/i, name: 'Edeka' },
    { pattern: /penny/i, name: 'Penny' },
    { pattern: /norma/i, name: 'Norma' },
    { pattern: /dm[\s-]drogerie/i, name: 'dm' },
    { pattern: /rossmann/i, name: 'Rossmann' },
];

// Date patterns common in German receipts
const DATE_PATTERNS = [
    /(\d{2})[./](\d{2})[./](\d{4})/,    // DD.MM.YYYY or DD/MM/YYYY
    /(\d{2})[./](\d{2})[./](\d{2})/,    // DD.MM.YY
    /(\d{4})-(\d{2})-(\d{2})/,           // YYYY-MM-DD
];

// Patterns that indicate the total / end of items section
const TOTAL_PATTERNS = [
    /(?:summe|gesamt|total|zu\s*zahlen)\s*[:\s]*(\d+[.,]\d{2})/i,
];

// VAT patterns
const VAT_PATTERNS = [
    /(?:mwst|ust|steuer|vat)\s*[:\s]*(\d+[.,]\d{2})/i,
    /(?:\d+[.,]\d+\s*%)\s*(\d+[.,]\d{2})/i,
];

/**
 * Parse German price format: "1,29" or "1.29" → 1.29
 */
function parseGermanPrice(priceStr: string): number {
    const cleaned = priceStr.replace(',', '.');
    const value = parseFloat(cleaned);
    return isNaN(value) ? 0 : value;
}

/**
 * Detect store name from receipt text
 */
function detectStore(text: string): string | null {
    for (const store of STORE_PATTERNS) {
        if (store.pattern.test(text)) {
            return store.name;
        }
    }
    return null;
}

/**
 * Extract date from receipt text
 */
function extractDate(text: string): string | null {
    for (const pattern of DATE_PATTERNS) {
        const match = text.match(pattern);
        if (match) {
            return match[0];
        }
    }
    return null;
}

/**
 * Extract total from receipt text
 */
function extractTotal(text: string): number | null {
    for (const pattern of TOTAL_PATTERNS) {
        const match = text.match(pattern);
        if (match) {
            return parseGermanPrice(match[1]);
        }
    }
    return null;
}

/**
 * Extract VAT from receipt text
 */
function extractVAT(text: string): number | null {
    for (const pattern of VAT_PATTERNS) {
        const match = text.match(pattern);
        if (match) {
            return parseGermanPrice(match[1]);
        }
    }
    return null;
}

/**
 * Check if a line signals the end of the items section.
 * Everything after "Summe", "Gesamt", "Total", etc. is payment/tax info.
 */
function isTotalLine(line: string): boolean {
    return /^\s*(summe|gesamt|total|zu\s*zahlen|zwischensumme)\b/i.test(line);
}

/**
 * Check if a line should be skipped (header, footer, payment, tax, etc.)
 */
function isSkipLine(line: string): boolean {
    const skipPatterns = [
        // Total / subtotal
        /summe|gesamt|total|zu\s*zahlen|zwischensumme/i,
        // Tax-related
        /mwst|ust|steuer|vat|brutto|netto/i,
        // Payment-related
        /bar\b|ec\b|karte|visa|mastercard|girocard|kartenzahlung|r[uü]ckgeld|wechselgeld/i,
        // Receipt metadata
        /datum|uhrzeit|uhr\b|zeit\b|bon\s*nr|kassen|filiale|markt\s*nr/i,
        // Thank you / footer
        /vielen\s*dank|danke|beleg|quittung|kundenbeleg|k\s*u\s*n\s*d\s*e\s*n/i,
        // Currency and price headers
        /eur\b|€|preis/i,
        // Terminal / payment processing info
        /terminal|ta[\s-]*nr|bnr|pan\b|emv|geneh|kontaktlos|debit|credit/i,
        /proc[\s-]*code|vu[\s-]*nr|trace/i,
        // Percentage lines (tax breakdowns like "B 7,00% ...")
        /^\s*[A-B]\s+\d+[.,]\d+\s*%/i,
        // Store info like phone, address
        /tel\.|straße|str\.\s|plz|\d{5}\s+\w+/i,
        // Decorative / separator lines
        /^[\s\-=*_#.]+$/,
        // Lines with multiple prices (tax breakdown tables)
        /\d+[.,]\d{2}\s+\d+[.,]\d{2}\s+\d+[.,]\d{2}/,
        // Empty or very short lines
        /^\s*$/,
        /^.{0,2}$/,
        // Pfand / deposit
        /pfand|leergut|einweg|mehrweg/i,
        // GEPRUEFT, GENEHMIGUNG, etc.
        /gepr[uü]eft|genehmigung/i,
    ];

    return skipPatterns.some((p) => p.test(line));
}

/**
 * Parse individual line items from receipt text.
 * STOPS parsing after "Summe" (total) line — everything after is not items.
 */
function parseItems(text: string): ParsedItem[] {
    const items: ParsedItem[] = [];
    const lines = text.split('\n');

    // Pattern: item name followed by price (e.g., "Milch 1,29" or "Milch    1.29 A")
    // German receipts often have a tax category letter (A, B) at the end
    const itemPattern = /^(.+?)\s+(\d+[.,]\d{2})\s*[A-B]?\s*$/;

    // Pattern with quantity: "2 x Milch 2,58" or "2x Milch 2.58"
    const qtyPattern = /^(\d+)\s*[xX×]\s*(.+?)\s+(\d+[.,]\d{2})\s*[A-B]?\s*$/;

    let reachedTotal = false;

    for (const line of lines) {
        const trimmed = line.trim();

        // Once we hit "Summe" / "Total" — STOP. Everything after is not items.
        if (isTotalLine(trimmed)) {
            reachedTotal = true;
            break;
        }

        // Skip non-item lines (headers, addresses, etc.)
        if (isSkipLine(trimmed)) {
            continue;
        }

        // Try quantity pattern first (e.g., "2 x Milch 2,58")
        const qtyMatch = trimmed.match(qtyPattern);
        if (qtyMatch) {
            const qty = parseInt(qtyMatch[1], 10);
            const name = qtyMatch[2].trim();
            const price = parseGermanPrice(qtyMatch[3]);
            if (price > 0 && name.length > 1) {
                items.push({ name, price, quantity: qty });
                continue;
            }
        }

        // Try standard item pattern (e.g., "Buttercroissant 0,49 B")
        const itemMatch = trimmed.match(itemPattern);
        if (itemMatch) {
            const name = itemMatch[1].trim();
            const price = parseGermanPrice(itemMatch[2]);
            // Filter: price must be reasonable, name must be real text
            if (price > 0 && price < 500 && name.length > 1) {
                items.push({ name, price, quantity: 1 });
            }
        }
    }

    // Fallback: if we never hit a total line and found no items,
    // the receipt format may be different — try without the stop
    if (items.length === 0 && !reachedTotal) {
        for (const line of lines) {
            const trimmed = line.trim();
            if (isSkipLine(trimmed)) continue;

            const itemMatch = trimmed.match(itemPattern);
            if (itemMatch) {
                const name = itemMatch[1].trim();
                const price = parseGermanPrice(itemMatch[2]);
                if (price > 0 && price < 500 && name.length > 1) {
                    items.push({ name, price, quantity: 1 });
                }
            }
        }
    }

    return items;
}

/**
 * Main receipt parsing function
 * Takes raw OCR text and returns structured receipt data
 */
export function parseReceiptText(rawText: string): ParsedReceipt {
    const storeName = detectStore(rawText);
    const date = extractDate(rawText);
    const items = parseItems(rawText);
    const total = extractTotal(rawText);
    const vat = extractVAT(rawText);

    // Calculate subtotal from items if total not found
    const calculatedSubtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const subtotal = Math.round(calculatedSubtotal * 100) / 100;

    return {
        storeName,
        date,
        items,
        subtotal,
        vat,
        total: total ?? subtotal,
        rawText,
    };
}
