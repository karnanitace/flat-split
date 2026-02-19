/**
 * Balance calculation engine for FlatSplit
 * Computes net balances per user in a group and simplifies debts
 */

export interface Expense {
    id: string;
    paid_by: string;
    total_amount: number;
    splits: {
        user_id: string;
        amount_owed: number;
    }[];
}

export interface Settlement {
    id: string;
    from_user: string;
    to_user: string;
    amount: number;
}

export interface Balance {
    userId: string;
    amount: number; // positive = owed money, negative = owes money
}

export interface Debt {
    from: string;
    to: string;
    amount: number;
}

/**
 * Calculate net balances for all users in a group
 * Positive balance = others owe you
 * Negative balance = you owe others
 */
export function calculateBalances(
    expenses: Expense[],
    settlements: Settlement[]
): Map<string, number> {
    const balances = new Map<string, number>();

    // Process expenses
    for (const expense of expenses) {
        // Payer gets credit for the total
        const currentPayerBalance = balances.get(expense.paid_by) || 0;
        balances.set(expense.paid_by, currentPayerBalance + expense.total_amount);

        // Each participant owes their share
        for (const split of expense.splits) {
            const currentBalance = balances.get(split.user_id) || 0;
            balances.set(split.user_id, currentBalance - split.amount_owed);
        }
    }

    // Process settlements
    for (const settlement of settlements) {
        // from_user paid to_user, so from_user's balance increases
        const fromBalance = balances.get(settlement.from_user) || 0;
        balances.set(settlement.from_user, fromBalance + settlement.amount);

        // to_user received payment, so their balance decreases
        const toBalance = balances.get(settlement.to_user) || 0;
        balances.set(settlement.to_user, toBalance - settlement.amount);
    }

    return balances;
}

/**
 * Simplify debts - minimize number of transactions
 * Uses a greedy approach: match largest creditor with largest debtor
 */
export function simplifyDebts(balances: Map<string, number>): Debt[] {
    const creditors: { userId: string; amount: number }[] = [];
    const debtors: { userId: string; amount: number }[] = [];

    balances.forEach((amount, userId) => {
        const rounded = Math.round(amount * 100) / 100;
        if (rounded > 0.01) {
            creditors.push({ userId, amount: rounded });
        } else if (rounded < -0.01) {
            debtors.push({ userId, amount: Math.abs(rounded) });
        }
    });

    // Sort descending by amount
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);

    const debts: Debt[] = [];
    let i = 0;
    let j = 0;

    while (i < creditors.length && j < debtors.length) {
        const settleAmount = Math.min(creditors[i].amount, debtors[j].amount);

        if (settleAmount > 0.01) {
            debts.push({
                from: debtors[j].userId,
                to: creditors[i].userId,
                amount: Math.round(settleAmount * 100) / 100,
            });
        }

        creditors[i].amount -= settleAmount;
        debtors[j].amount -= settleAmount;

        if (creditors[i].amount < 0.01) i++;
        if (debtors[j].amount < 0.01) j++;
    }

    return debts;
}

/**
 * Get a user's total balance across a group
 * Returns: { owed: total others owe you, owing: total you owe others }
 */
export function getUserBalance(
    userId: string,
    debts: Debt[]
): { owed: number; owing: number } {
    let owed = 0;
    let owing = 0;

    for (const debt of debts) {
        if (debt.to === userId) {
            owed += debt.amount;
        }
        if (debt.from === userId) {
            owing += debt.amount;
        }
    }

    return {
        owed: Math.round(owed * 100) / 100,
        owing: Math.round(owing * 100) / 100,
    };
}

/**
 * Split an amount equally among participants
 */
export function splitEqual(totalAmount: number, participantIds: string[]): Map<string, number> {
    const splits = new Map<string, number>();
    const perPerson = Math.floor((totalAmount / participantIds.length) * 100) / 100;
    const remainder = Math.round((totalAmount - perPerson * participantIds.length) * 100) / 100;

    participantIds.forEach((id, index) => {
        splits.set(id, index === 0 ? perPerson + remainder : perPerson);
    });

    return splits;
}

/**
 * Format a currency amount for display
 */
export function formatCurrency(amount: number): string {
    return new Intl.NumberFormat('de-DE', {
        style: 'currency',
        currency: 'EUR',
    }).format(amount);
}
