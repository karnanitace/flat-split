'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useFormik } from 'formik';
import { createClient } from '@/lib/supabase/client';
import { deletePaymentDetails, savePaymentDetails } from '@/app/actions/payments';
import {
  SAMPLE_IBAN,
  accountHolderError,
  formatIban,
  ibanError,
  normalizeAccountHolder,
  normalizeIban,
} from '@/lib/sepaPayment';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Notice from '@/components/ui/Notice';

interface BankDetails {
  iban: string;
  accountHolder: string;
}

export default function BankDetailsSection({ userId, defaultName }: { userId: string; defaultName: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [details, setDetails] = useState<BankDetails | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    supabase
      .from('payment_details')
      .select('iban, account_holder')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setStatus('failed');
          return;
        }
        setDetails(data ? { iban: data.iban, accountHolder: data.account_holder } : null);
        setStatus('ready');
      });

    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      accountHolder: details?.accountHolder ?? defaultName,
      iban: details ? formatIban(details.iban) : '',
    },
    validate: (values) => {
      const iban = ibanError(normalizeIban(values.iban));
      const accountHolder = accountHolderError(normalizeAccountHolder(values.accountHolder));
      return {
        ...(iban && { iban }),
        ...(accountHolder && { accountHolder }),
      };
    },
    onSubmit: async (values) => {
      setError(null);
      const result = await savePaymentDetails(values);
      if (result.error !== null) {
        setError(result.error);
      } else if (result.data) {
        setDetails(result.data);
        setEditing(false);
      }
    },
  });

  const remove = async () => {
    setError(null);
    setRemoving(true);
    const result = await deletePaymentDetails();
    setRemoving(false);
    if (result.error) {
      setError(result.error);
    } else {
      setDetails(null);
      setEditing(false);
    }
  };

  const isSample = details?.iban === SAMPLE_IBAN;

  return (
    <section className="setting" aria-labelledby="profile-bank">
      <h2 id="profile-bank">Bank details</h2>
      <div className="stack stack--tight min-w-0">
        {error && <Notice>{error}</Notice>}
        {status === 'failed' && <Notice>Could not load your bank details.</Notice>}

        {status === 'ready' && !editing && details && (
          <>
            <dl className="setting__rows m-0">
              <div className="setting__row">
                <dt className="setting__term">Name</dt>
                <dd className="setting__value m-0">{details.accountHolder}</dd>
              </div>
              <div className="setting__row">
                <dt className="setting__term">IBAN</dt>
                <dd className="setting__value m-0">{formatIban(details.iban)}</dd>
              </div>
            </dl>
            {isSample ? (
              <p className="text-sm text-muted">Demo accounts use a sample IBAN that can’t receive money.</p>
            ) : (
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button variant="ghost" size="sm" loading={removing} onClick={remove}>
                  Remove
                </Button>
              </div>
            )}
          </>
        )}

        {status === 'ready' && !editing && !details && (
          <>
            <p className="text-sm text-muted">
              Add your IBAN so flatmates can pay you by scanning a QR code in their banking app.
            </p>
            <div>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                Add IBAN
              </Button>
            </div>
          </>
        )}

        {status === 'ready' && editing && (
          <form onSubmit={formik.handleSubmit} className="stack" noValidate>
            <Input
              label="Name on your bank account"
              autoComplete="name"
              {...formik.getFieldProps('accountHolder')}
              error={formik.touched.accountHolder ? formik.errors.accountHolder : undefined}
            />
            <Input
              label="IBAN"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder="DE00 0000 0000 0000 0000 00"
              {...formik.getFieldProps('iban')}
              error={formik.touched.iban ? formik.errors.iban : undefined}
            />
            <p className="text-sm text-muted">
              Use the name exactly as your bank shows it, or payers may see a name mismatch warning. Members of your groups can see these details.
            </p>
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={formik.isSubmitting}>
                Save
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={formik.isSubmitting}
                onClick={() => {
                  formik.resetForm();
                  setError(null);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
