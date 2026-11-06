/**
 * Receipt splitting engine.
 *
 * Works in whole cents so every split adds up to exactly what was paid.
 * Balances credit the payer with the expense total and debit each split, so
 * splits that don't sum to the total would create or lose money in the group.
 */

export type LineKind =
    | 'item' // a product
    | 'deposit' // Pfand charged on a bottle or can; whoever keeps it gets the money back later
    | 'refund' // Leergut or Pfandbon redeemed; belongs to whoever returned the bottles
    | 'discount' // a coupon or Rabatt, on one product or the whole receipt
    | 'adjustment'; // the gap between the listed lines and the printed total

export interface ParsedItem {
    name: string;
    /** Total for the whole line, negative for refunds and discounts. */
    price: number;
    /** Whole pieces on the line. Weighed goods are 1, because they can't be counted out. */
    quantity: number;
    kind: LineKind;
    /** Index of the product a deposit or discount belongs to. */
    linkedTo: number | null;
    /** The receipt's working, e.g. "6 × 0,79" or "0,118 kg × 7,99 €/kg". */
    detail: string | null;
}

export type LineAssignment =
    | { type: 'even'; people: string[] } // shared equally between these people
    | { type: 'units'; units: Record<string, number> } // pieces per person
    | { type: 'follow' } // same people and ratio as the linked product
    | { type: 'proportional' }; // by each person's share of the products

export type SplitMode = 'all' | 'select';

export interface PersonShare {
    userId: string;
    /** What this person owes for the receipt, after their refunds and discounts. */
    amount: number;
    /** Part of the amount that is Pfand they can get back. */
    deposit: number;
    /** Refunds taken off the amount, as a positive number. */
    refund: number;
}

export interface SplitResult {
    shares: PersonShare[];
    /** Indexes of the lines that still need someone assigned. */
    unassigned: number[];
}

const toCents = (euros: number) => Math.round(euros * 100);
const toEuros = (cents: number) => cents / 100;

/** Divides cents by weight, handing leftover cents to the largest remainders. */
function allocate(cents: number, weights: [string, number][]): Map<string, number> {
    const result = new Map<string, number>();
    const totalWeight = weights.reduce((sum, [, weight]) => sum + weight, 0);
    if (totalWeight <= 0) return result;

    const sign = cents < 0 ? -1 : 1;
    const whole = Math.abs(cents);
    const parts = weights.map(([id, weight]) => {
        const exact = (whole * weight) / totalWeight;
        const floor = Math.floor(exact);
        return { id, floor, remainder: exact - floor };
    });

    let leftover = whole - parts.reduce((sum, part) => sum + part.floor, 0);
    const byRemainder = [...parts].sort((a, b) => b.remainder - a.remainder);
    for (const part of byRemainder) {
        if (leftover <= 0) break;
        part.floor += 1;
        leftover -= 1;
    }

    parts.forEach((part) => result.set(part.id, sign * part.floor));
    return result;
}

/** Who a directly assigned line goes to, or null while it's incomplete. */
function directWeights(assignment: LineAssignment, quantity: number): [string, number][] | null {
    if (assignment.type === 'even') {
        return assignment.people.length > 0 ? assignment.people.map((id) => [id, 1]) : null;
    }
    if (assignment.type === 'units') {
        const entries = Object.entries(assignment.units).filter(([, units]) => units > 0);
        const assigned = entries.reduce((sum, [, units]) => sum + units, 0);
        return assigned === quantity ? entries : null;
    }
    return null;
}

/** Pieces of a line nobody has taken yet. */
export function unitsLeft(line: ParsedItem, assignment: LineAssignment): number {
    if (assignment.type !== 'units') return 0;
    const assigned = Object.values(assignment.units).reduce((sum, units) => sum + units, 0);
    return line.quantity - assigned;
}

/** Fills in what the user hasn't chosen, so every line has an assignment. */
export function resolveAssignments(
    lines: ParsedItem[],
    overrides: Record<number, LineAssignment>,
    context: { mode: SplitMode; payerId: string; selected: string[] }
): LineAssignment[] {
    const everyone: LineAssignment = { type: 'even', people: context.selected };

    return lines.map((line, index) => {
        // "Split all equally" only applies to products. Pfand, refunds and
        // coupons can still belong to one person.
        if (context.mode === 'all' && line.kind === 'item') return everyone;

        const override = overrides[index];
        if (override) return override;

        const linked = line.linkedTo !== null;
        switch (line.kind) {
            case 'deposit':
                if (linked) return { type: 'follow' };
                if (context.mode === 'all') return everyone;
                return line.quantity > 1 ? { type: 'units', units: {} } : { type: 'even', people: [] };
            case 'discount':
                return linked ? { type: 'follow' } : { type: 'proportional' };
            case 'refund':
                return { type: 'even', people: [context.payerId] };
            case 'item':
                return line.quantity > 1 ? { type: 'units', units: {} } : { type: 'even', people: [] };
            case 'adjustment':
                return { type: 'even', people: [] };
        }
    });
}

/** Works out what each person owes from the resolved assignments. */
export function computeSplit(lines: ParsedItem[], assignments: LineAssignment[]): SplitResult {
    const totals = new Map<string, { amount: number; deposit: number; refund: number }>();
    const productCents = new Map<string, number>();
    const weightsByLine = new Map<number, [string, number][]>();
    const unassigned: number[] = [];

    const post = (index: number, weights: [string, number][]) => {
        const line = lines[index];
        allocate(toCents(line.price), weights).forEach((cents, userId) => {
            const person = totals.get(userId) ?? { amount: 0, deposit: 0, refund: 0 };
            person.amount += cents;
            if (line.kind === 'deposit') person.deposit += cents;
            if (line.kind === 'refund') person.refund -= cents;
            totals.set(userId, person);
            if (line.kind === 'item') {
                productCents.set(userId, (productCents.get(userId) ?? 0) + cents);
            }
        });
    };

    // Order matters: deposits follow their product, and receipt-wide discounts
    // are shared by what each person ended up with.
    lines.forEach((line, index) => {
        const assignment = assignments[index];
        if (assignment.type === 'follow' || assignment.type === 'proportional') return;

        const weights = directWeights(assignment, line.quantity);
        if (!weights) {
            unassigned.push(index);
            return;
        }
        weightsByLine.set(index, weights);
        post(index, weights);
    });

    lines.forEach((line, index) => {
        if (assignments[index].type !== 'follow') return;

        const weights = line.linkedTo === null ? undefined : weightsByLine.get(line.linkedTo);
        // A follower is only waiting on its product, so it isn't flagged itself
        // unless it has no product to wait on.
        if (weights) post(index, weights);
        else if (line.linkedTo === null) unassigned.push(index);
    });

    assignments.forEach((assignment, index) => {
        if (assignment.type !== 'proportional') return;

        const weights = [...productCents.entries()].filter(([, cents]) => cents > 0);
        if (weights.length > 0) post(index, weights);
        else unassigned.push(index);
    });

    return {
        shares: [...totals.entries()].map(([userId, person]) => ({
            userId,
            amount: toEuros(person.amount),
            deposit: toEuros(person.deposit),
            refund: toEuros(person.refund),
        })),
        unassigned: unassigned.sort((a, b) => a - b),
    };
}

const REFUND_NAME = /leergut|pfand\s*-?\s*(bon|gutschein|rückgabe|rueckgabe|retour)|rückgabe|flaschenbon/i;
const DEPOSIT_NAME = /pfand|einweg|mehrweg/i;
const DISCOUNT_NAME = /rabatt|coupon|gutschein|preisvorteil|nachlass|ersparnis/i;
const KINDS: LineKind[] = ['item', 'deposit', 'refund', 'discount'];

/**
 * Trusts the AI's label, correcting only what the sign contradicts. The name
 * check is a fallback for a missing label: on its own it would call an
 * Einweggrill a deposit.
 */
function classify(name: string, price: number, kind: unknown): LineKind {
    if (KINDS.includes(kind as LineKind)) {
        if (price < 0 && kind === 'deposit') return 'refund';
        if (price < 0 && kind === 'item') return 'discount';
        return kind as LineKind;
    }
    if (REFUND_NAME.test(name)) return 'refund';
    if (DEPOSIT_NAME.test(name)) return price < 0 ? 'refund' : 'deposit';
    if (DISCOUNT_NAME.test(name) || price < 0) return 'discount';
    return 'item';
}

/** Turns the AI's raw line items into clean lines with the right sign and links. */
export function normalizeLines(rawItems: unknown): ParsedItem[] {
    if (!Array.isArray(rawItems)) return [];

    const kept: { line: ParsedItem; rawLink: unknown; rawIndex: number }[] = [];

    rawItems.forEach((raw, rawIndex) => {
        const name = String(raw?.name ?? '').trim();
        const price = Number(raw?.lineTotal ?? raw?.price) || 0;
        if (!name || price === 0) return;

        const kind = classify(name, price, raw?.kind);
        const size = Math.abs(toEuros(toCents(price)));
        const quantity = Number(raw?.quantity);

        kept.push({
            rawIndex,
            rawLink: raw?.appliesTo,
            line: {
                name,
                price: kind === 'refund' || kind === 'discount' ? -size : size,
                // Whole pieces only: 0.118 kg of chilli can't be counted out.
                quantity: Number.isInteger(quantity) && quantity > 1 ? quantity : 1,
                kind,
                linkedTo: null,
                detail: raw?.detail ? String(raw.detail).trim() : null,
            },
        });
    });

    const newIndex = new Map(kept.map((entry, index) => [entry.rawIndex, index]));

    return kept.map(({ line, rawLink }) => {
        if (line.kind !== 'deposit' && line.kind !== 'discount') return line;
        if (rawLink === null || rawLink === undefined) return line;

        const target = newIndex.get(Number(rawLink));
        const isProduct = target !== undefined && kept[target].line.kind === 'item';
        return isProduct ? { ...line, linkedTo: target } : line;
    });
}

/**
 * Makes the lines add up to the amount paid. The returned total is what the
 * payer was charged; if lines are missing, the gap becomes an 'adjustment' line
 * that someone has to claim, so it can never vanish into the split.
 */
export function reconcileReceipt(
    lines: ParsedItem[],
    printedTotal: number | null
): { lines: ParsedItem[]; total: number } {
    const sumOf = (subset: ParsedItem[]) => subset.reduce((sum, line) => sum + toCents(line.price), 0);
    const listed = sumOf(lines);

    if (printedTotal === null || !Number.isFinite(printedTotal)) {
        return { lines, total: toEuros(listed) };
    }

    const printed = toCents(printedTotal);
    if (printed === listed) return { lines, total: toEuros(listed) };

    // Vouchers are often printed under Summe as a payment, so the AI can read
    // Summe as the total even though less was charged.
    const refunds = sumOf(lines.filter((line) => line.kind === 'refund'));
    if (refunds !== 0 && printed === listed - refunds) {
        return { lines, total: toEuros(listed) };
    }

    const gap = printed - listed;
    const adjustment: ParsedItem = {
        name: gap < 0 ? 'Coupon or discount not listed' : 'Amount not listed',
        price: toEuros(gap),
        quantity: 1,
        kind: 'adjustment',
        linkedTo: null,
        detail: null,
    };

    return { lines: [...lines, adjustment], total: toEuros(printed) };
}
