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

    const { error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', expenseId)
        .eq('paid_by', user.id);

    if (error) {
        return { error: error.message };
    }

    revalidatePath(`/groups/${groupId}`);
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

    const { error } = await supabase
        .from('settlements')
        .insert({
            group_id: formData.groupId,
            from_user: user.id,
            to_user: formData.toUserId,
            amount: formData.amount,
        });

    if (error) {
        return { error: error.message };
    }

    revalidatePath(`/groups/${formData.groupId}`);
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

    const trimmedCode = inviteCode.trim().toUpperCase();

    // Find group by invite code (case-insensitive)
    const { data: group, error: findError } = await supabase
        .from('groups')
        .select('id')
        .eq('invite_code', trimmedCode)
        .maybeSingle();

    if (findError) {
        console.error('joinGroup find error:', findError);
        return { error: 'Failed to look up invite code' };
    }

    if (!group) {
        return { error: 'Invalid invite code' };
    }

    // Check if already a member (maybeSingle avoids error on no rows)
    const { data: existing } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', group.id)
        .eq('user_id', user.id)
        .maybeSingle();

    if (existing) {
        return { error: 'Already a member of this group' };
    }

    // Join group
    const { error: joinError } = await supabase
        .from('group_members')
        .insert({
            group_id: group.id,
            user_id: user.id,
            role: 'member',
        });

    if (joinError) {
        console.error('joinGroup insert error:', joinError);
        return { error: joinError.message };
    }

    revalidatePath('/groups');
    return { data: group, error: null };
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
