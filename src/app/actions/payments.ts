'use server';

import { createClient } from '@/lib/supabase/server';
import {
    accountHolderError,
    ibanError,
    normalizeAccountHolder,
    normalizeIban,
} from '@/lib/sepaPayment';

const DEMO_MESSAGE = 'Demo accounts use a sample IBAN. Create your own account to add real bank details.';

export async function savePaymentDetails(formData: { iban: string; accountHolder: string }) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    const iban = normalizeIban(formData.iban);
    const accountHolder = normalizeAccountHolder(formData.accountHolder);

    const invalid = ibanError(iban) || accountHolderError(accountHolder);
    if (invalid) {
        return { error: invalid };
    }

    const { error } = await supabase
        .from('payment_details')
        .upsert(
            {
                user_id: user.id,
                iban,
                account_holder: accountHolder,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
        );

    if (error) {
        console.error('savePaymentDetails error:', error);
        return { error: error.code === '42501' ? DEMO_MESSAGE : 'Could not save your bank details' };
    }

    return { data: { iban, accountHolder }, error: null };
}

export async function deletePaymentDetails() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { error: 'Not authenticated' };
    }

    const { error } = await supabase
        .from('payment_details')
        .delete()
        .eq('user_id', user.id);

    if (error) {
        console.error('deletePaymentDetails error:', error);
        return { error: 'Could not remove your bank details' };
    }

    return { error: null };
}
