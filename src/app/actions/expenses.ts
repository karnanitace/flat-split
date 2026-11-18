'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export async function createExpense(formData: {
    groupId: string;
    description: string;
    totalAmount: number;
    paidBy?: string;
    splitType: 'equal' | 'exact' | 'percentage' | 'items';
    splits: { userId: string; amountOwed: number }[];
    receiptUrl?: string;
    storeName?: string;
    items?: { itemName: string; price: number; quantity?: number }[];
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    const payerId = formData.paidBy || user.id;

    // Someone else can only be the payer if they belong to this group
    if (payerId !== user.id) {
        const { data: payerMembership } = await supabase
            .from('group_members')
            .select('user_id')
            .eq('group_id', formData.groupId)
            .eq('user_id', payerId)
            .maybeSingle();

        if (!payerMembership) {
            return { error: 'The payer must be a member of this group' };
        }
    }

    // Create expense
    const { data: expense, error: expenseError } = await supabase
        .from('expenses')
        .insert({
            group_id: formData.groupId,
            paid_by: payerId,
            description: formData.description,
            total_amount: formData.totalAmount,
            split_type: formData.splitType,
            receipt_url: formData.receiptUrl || null,
            store_name: formData.storeName || null,
        })
        .select()
        .single();

    if (expenseError) {
        if (payerId !== user.id && expenseError.code === '42501') {
            return { error: 'You can only record expenses you paid yourself for now. Choose yourself as the payer.' };
        }
        return { error: expenseError.message };
    }

    // Create splits
    const splitsData = formData.splits.map((split) => ({
        expense_id: expense.id,
        user_id: split.userId,
        amount_owed: split.amountOwed,
    }));

    const { error: splitsError } = await supabase
        .from('expense_splits')
        .insert(splitsData);

    if (splitsError) {
        return { error: splitsError.message };
    }

    // Create items if provided (from receipt scanning)
    if (formData.items && formData.items.length > 0) {
        const itemsData = formData.items.map((item) => ({
            expense_id: expense.id,
            item_name: item.itemName,
            price: item.price,
            quantity: item.quantity || 1,
        }));

        await supabase.from('expense_items').insert(itemsData);
    }

    revalidatePath(`/groups/${formData.groupId}`);
    return { data: expense, error: null };
}

export async function deleteExpense(expenseId: string, groupId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    // Any group member may delete; the database policy enforces membership
    const { data, error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', expenseId)
        .select('id');

    if (error) {
        console.error('deleteExpense error:', error);
        return { error: 'Could not delete the expense' };
    }

    if (!data || data.length === 0) {
        return { error: 'This expense was already removed, or you can’t delete it.' };
    }

    revalidatePath(`/groups/${groupId}`);
    return { error: null };
}

export async function updateExpense(formData: {
    expenseId: string;
    groupId: string;
    description: string;
    totalAmount: number;
    paidBy: string;
    splitType: 'equal' | 'exact' | 'percentage' | 'items';
    splits: { userId: string; amountOwed: number }[];
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    // Expense and splits change together in one transaction in the database
    const { data: status, error } = await supabase.rpc('update_expense', {
        p_expense_id: formData.expenseId,
        p_description: formData.description,
        p_total_amount: formData.totalAmount,
        p_paid_by: formData.paidBy,
        p_split_type: formData.splitType,
        p_splits: formData.splits.map((s) => ({ user_id: s.userId, amount_owed: s.amountOwed })),
    });

    if (error) {
        console.error('updateExpense error:', error);
        return { error: 'Could not save the changes' };
    }

    if (status === 'not_found') {
        return { error: 'This expense was removed, or you’re no longer in this group.' };
    }

    if (status !== 'updated') {
        return { error: 'Check the amount, payer and split, then try again.' };
    }

    revalidatePath(`/groups/${formData.groupId}`);
    return { error: null };
}

export async function settleDebt(formData: {
    groupId: string;
    toUserId: string;
    amount: number;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    // Balances only change once the recipient confirms, so this goes through the database
    const { data: status, error } = await supabase.rpc('record_settlement', {
        p_group_id: formData.groupId,
        p_to_user: formData.toUserId,
        p_amount: formData.amount,
    });

    if (error) {
        console.error('settleDebt error:', error);
        return { error: 'Could not record the payment' };
    }

    if (status === 'duplicate') {
        return { error: 'This payment is already waiting to be confirmed.' };
    }

    if (status !== 'pending' && status !== 'confirmed') {
        return { error: 'Could not record the payment' };
    }

    revalidatePath(`/groups/${formData.groupId}`);
    return { error: null };
}

export async function respondToSettlement(settlementId: string, accept: boolean) {
    const supabase = await createClient();

    const { data: updated, error } = await supabase.rpc('respond_to_settlement', {
        p_settlement_id: settlementId,
        p_accept: accept,
    });

    if (error) {
        console.error('respondToSettlement error:', error);
        return { error: 'Could not update the payment' };
    }

    if (!updated) {
        return { error: 'This payment was already updated or withdrawn.' };
    }

    return { error: null };
}

/** Withdraws a pending payment or dismisses a rejected one. Confirmed ones can't be removed. */
export async function removeSettlement(settlementId: string) {
    const supabase = await createClient();

    const { data, error } = await supabase
        .from('settlements')
        .delete()
        .eq('id', settlementId)
        .select('id');

    if (error) {
        console.error('removeSettlement error:', error);
        return { error: 'Could not remove the payment' };
    }

    if (!data || data.length === 0) {
        return { error: 'This payment was already confirmed or removed.' };
    }

    return { error: null };
}

export async function createGroup(formData: {
    name: string;
    description?: string;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    // Create group
    const { data: group, error: groupError } = await supabase
        .from('groups')
        .insert({
            name: formData.name,
            description: formData.description || null,
            created_by: user.id,
        })
        .select()
        .single();

    if (groupError) {
        return { error: groupError.message };
    }

    // Add creator as admin member
    const { error: memberError } = await supabase
        .from('group_members')
        .insert({
            group_id: group.id,
            user_id: user.id,
            role: 'admin',
        });

    if (memberError) {
        return { error: memberError.message };
    }

    revalidatePath('/groups');
    return { data: group, error: null };
}

export async function joinGroup(inviteCode: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    // Groups aren't readable before joining, so the database checks the code
    const { data: result, error: joinError } = await supabase.rpc('join_group', { code: inviteCode });

    if (joinError) {
        console.error('joinGroup error:', joinError);
        return { error: 'Failed to join group' };
    }

    if (result.status === 'invalid') {
        return { error: 'Invalid invite code' };
    }

    if (result.status === 'already_member') {
        return { error: 'Already a member of this group' };
    }

    if (result.status === 'demo') {
        return { error: 'Demo accounts can’t join other groups. Create your own account to try this.' };
    }

    if (result.status !== 'joined') {
        return { error: 'Failed to join group' };
    }

    revalidatePath('/groups');
    return { data: { id: result.group_id as string }, error: null };
}

export async function leaveGroup(groupId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    const { error } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('user_id', user.id);

    if (error) {
        return { error: error.message };
    }

    revalidatePath('/groups');
    return { error: null };
}
