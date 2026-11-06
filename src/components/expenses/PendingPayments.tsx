'use client';

import React, { useState } from 'react';
import { removeSettlement, respondToSettlement } from '@/app/actions/expenses';
import Button from '@/components/ui/Button';
import Money from '@/components/ui/Money';
import Notice from '@/components/ui/Notice';

export interface PaymentRecord {
  id: string;
  from_user: string;
  to_user: string;
  amount: number;
  status: string;
  groupName?: string;
}

/** Payments this user has to act on, or is waiting on. Other people's stay hidden. */
export function paymentsFor<T extends PaymentRecord>(settlements: T[], userId: string): T[] {
  return settlements.filter(
    (s) =>
      (s.status === 'pending' && (s.to_user === userId || s.from_user === userId)) ||
      (s.status === 'rejected' && s.from_user === userId)
  );
}

interface PendingPaymentsProps {
  payments: PaymentRecord[];
  people: Record<string, { name: string }>;
  currentUserId?: string;
  onChanged: () => void | Promise<void>;
}

export default function PendingPayments({ payments, people, currentUserId, onChanged }: PendingPaymentsProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (payments.length === 0) return null;

  const nameOf = (id: string) => people[id]?.name || 'Someone';

  const act = async (id: string, action: () => Promise<{ error: string | null }>) => {
    setBusyId(id);
    setError(null);
    const result = await action();
    if (result.error) setError(result.error);
    await onChanged();
    setBusyId(null);
  };

  return (
    <section className="stack stack--tight" aria-labelledby="pending-payments">
      <div className="section-head">
        <h2 id="pending-payments">Payments</h2>
      </div>

      {error && <Notice>{error}</Notice>}

      <ul className="ledger">
        {payments.map((payment) => {
          const isRecipient = payment.to_user === currentUserId;
          const busy = busyId !== null;
          const title = isRecipient
            ? `${nameOf(payment.from_user)} says they paid you`
            : payment.status === 'rejected'
              ? `${nameOf(payment.to_user)} didn’t receive this payment`
              : `Waiting for ${nameOf(payment.to_user)} to confirm`;

          return (
            <li key={payment.id} className="ledger__item">
              <div className="ledger__row">
                <span className="ledger__main">
                  <span className="ledger__title">{title}</span>
                  <span className="ledger__meta">
                    {payment.groupName ? `${payment.groupName}. ` : ''}
                    {isRecipient
                      ? 'Check your bank before confirming.'
                      : payment.status === 'rejected'
                        ? 'The debt is still open.'
                        : 'The debt stays open until then.'}
                  </span>
                </span>
                <Money amount={payment.amount} tone={isRecipient ? 'positive' : undefined} />
              </div>

              <div className="flex gap-2 pb-3">
                {isRecipient ? (
                  <>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => act(payment.id, () => respondToSettlement(payment.id, true))}
                    >
                      Confirm received
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => act(payment.id, () => respondToSettlement(payment.id, false))}
                    >
                      Not received
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => act(payment.id, () => removeSettlement(payment.id))}
                  >
                    {payment.status === 'rejected' ? 'Dismiss' : 'Cancel payment'}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
