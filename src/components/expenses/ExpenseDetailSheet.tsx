'use client';

import React, { useEffect, useMemo, useState } from 'react';
import BottomSheet from '@/components/ui/BottomSheet';
import Avatar from '@/components/ui/Avatar';
import Money from '@/components/ui/Money';
import SplitLine from '@/components/ui/SplitLine';
import Button from '@/components/ui/Button';
import Notice from '@/components/ui/Notice';
import { Pencil, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatLongDate } from '@/lib/dates';

export interface Person {
  name: string;
  avatar_url?: string | null;
}

export interface ExpenseDetail {
  id: string;
  description: string;
  total_amount: number;
  paid_by: string;
  created_at: string;
  split_type: string;
  store_name?: string | null;
  receipt_url?: string | null;
  expense_splits?: { user_id: string; amount_owed: number }[];
}

interface ExpenseItem {
  id: string;
  item_name: string;
  price: number;
  quantity: number;
}

interface ExpenseDetailSheetProps {
  expense: ExpenseDetail | null;
  people: Record<string, Person>;
  currentUserId?: string;
  onClose: () => void;
  onEdit?: (expense: ExpenseDetail) => void;
  /** Resolves to an error message when the expense could not be deleted. */
  onDelete?: (expense: ExpenseDetail) => Promise<string | null>;
}

const splitLabels: Record<string, string> = {
  equal: 'Split equally',
  exact: 'Split by exact amounts',
  percentage: 'Split by percentage',
  items: 'Split by receipt item',
};

export default function ExpenseDetailSheet({
  expense,
  people,
  currentUserId,
  onClose,
  onEdit,
  onDelete,
}: ExpenseDetailSheetProps) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<ExpenseItem[]>([]);
  // Keyed by expense id so opening another expense starts without a pending confirm or error
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState<{ id: string; message: string } | null>(null);
  const expenseId = expense?.id;
  const confirmingDelete = !!expenseId && confirmingId === expenseId;
  const deleteError = deleteFailure && deleteFailure.id === expenseId ? deleteFailure.message : null;

  const handleDelete = async () => {
    if (!expense || !onDelete) return;
    setDeleting(true);
    setDeleteFailure(null);
    const failure = await onDelete(expense);
    setDeleting(false);
    if (failure) setDeleteFailure({ id: expense.id, message: failure });
  };

  useEffect(() => {
    if (!expenseId) return;
    let cancelled = false;

    supabase
      .from('expense_items')
      .select('*')
      .eq('expense_id', expenseId)
      .then(({ data }) => {
        if (!cancelled) setItems((data || []) as ExpenseItem[]);
      });

    return () => {
      cancelled = true;
      setItems([]);
    };
  }, [expenseId, supabase]);

  const nameOf = (id: string) => (id === currentUserId ? 'You' : people[id]?.name || 'Unknown');
  const splits = expense?.expense_splits || [];

  return (
    <BottomSheet isOpen={!!expense} onClose={onClose} title={expense?.description}>
      {expense && (
        <div className="stack">
          <div>
            <Money amount={expense.total_amount} size="hero" />
            <p className="mt-2 text-ink-2">
              {nameOf(expense.paid_by)} paid on {formatLongDate(expense.created_at)}
              {expense.store_name ? ` at ${expense.store_name}` : ''}.
            </p>
          </div>

          <section className="stack stack--tight" aria-label="Who owes what">
            <div className="section-head">
              <h3>{splitLabels[expense.split_type] || 'Split'}</h3>
            </div>
            <SplitLine
              label={`Shared between ${splits.length} ${splits.length === 1 ? 'person' : 'people'}`}
              parts={splits.map((s) => ({
                key: s.user_id,
                value: s.amount_owed,
                tone: s.user_id === currentUserId ? 'you' : undefined,
              }))}
            />
            <ul className="ledger">
              {splits.map((split) => (
                <li key={split.user_id} className="ledger__item">
                  <div className="ledger__row">
                    <Avatar name={people[split.user_id]?.name || '?'} src={people[split.user_id]?.avatar_url} size="sm" />
                    <span className="ledger__main">
                      <span className="ledger__title">{nameOf(split.user_id)}</span>
                    </span>
                    <Money amount={split.amount_owed} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="ledger__total">
              <span>Total</span>
              <Money amount={expense.total_amount} />
            </div>
          </section>

          {items.length > 0 && (
            <section className="stack stack--tight" aria-label="Receipt items">
              <div className="section-head">
                <h3>Receipt items</h3>
              </div>
              <ul className="ledger">
                {items.map((item) => (
                  <li key={item.id} className="ledger__item">
                    <div className="ledger__row">
                      <span className="ledger__main">
                        <span className="ledger__title">{item.item_name}</span>
                        {item.quantity > 1 && <span className="ledger__meta">Qty: {item.quantity}</span>}
                      </span>
                      <Money amount={item.price} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {expense.receipt_url && (
            <a className="link" href={expense.receipt_url} target="_blank" rel="noreferrer">
              View the receipt photo
            </a>
          )}

          {(onEdit || onDelete) && (
            <div className="stack stack--tight">
              {deleteError && <Notice>{deleteError}</Notice>}
              {confirmingDelete ? (
                <>
                  <p className="text-ink-2" role="status">
                    Delete this expense? Everyone’s balances will be recalculated without it.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="danger" fullWidth loading={deleting} onClick={handleDelete}>
                      Delete
                    </Button>
                    <Button
                      variant="secondary"
                      fullWidth
                      disabled={deleting}
                      onClick={() => setConfirmingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex gap-2">
                  {onEdit && (
                    <Button variant="secondary" fullWidth onClick={() => onEdit(expense)}>
                      <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                      Edit
                    </Button>
                  )}
                  {onDelete && (
                    <Button variant="ghost" fullWidth onClick={() => setConfirmingId(expense.id)}>
                      <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
