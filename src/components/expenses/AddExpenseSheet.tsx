'use client';

import React, { useState } from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import BottomSheet from '@/components/ui/BottomSheet';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Avatar from '@/components/ui/Avatar';
import Money from '@/components/ui/Money';
import Notice from '@/components/ui/Notice';
import Segmented from '@/components/ui/Segmented';
import SplitLine from '@/components/ui/SplitLine';
import { parseDecimal, sanitizeDecimalInput } from '@/lib/decimal';

interface Member {
  id: string;
  name: string;
  avatar_url: string | null;
}

/** An existing expense to edit. Without one the sheet adds a new expense. */
export interface EditableExpense {
  id: string;
  description: string;
  total_amount: number;
  paid_by: string;
  split_type: string;
  expense_splits?: { user_id: string; amount_owed: number }[];
}

export interface ExpenseFormData {
  description: string;
  totalAmount: number;
  paidBy?: string;
  splitType: 'equal' | 'exact' | 'percentage' | 'items';
  splits: { userId: string; amountOwed: number }[];
}

interface AddExpenseSheetProps {
  isOpen: boolean;
  onClose: () => void;
  members: Member[];
  currentUserId?: string;
  expense?: EditableExpense | null;
  /** Resolves to an error message when the expense could not be saved. */
  onSubmit: (data: ExpenseFormData) => Promise<string | null | void>;
}

const expenseSchema = Yup.object({
  description: Yup.string().required('Description is required'),
  totalAmount: Yup.string()
    .required('Amount is required')
    .test('is-number', 'Enter a valid amount', (v) => !Number.isNaN(parseDecimal(v)))
    .test('positive', 'Amount must be positive', (v) => parseDecimal(v) > 0),
});

type SplitType = 'equal' | 'exact' | 'percentage';

const splitOptions: { value: SplitType; label: string }[] = [
  { value: 'equal', label: 'Equal' },
  { value: 'exact', label: 'Exact' },
  { value: 'percentage', label: 'Percent' },
];

/** Form state that reproduces an existing expense's split. Receipt-item splits open as exact amounts. */
function initialSplitState(expense: EditableExpense) {
  const splits = expense.expense_splits || [];
  const splitType: SplitType =
    expense.split_type === 'percentage' ? 'percentage' : expense.split_type === 'equal' ? 'equal' : 'exact';
  const exactAmounts: Record<string, string> = {};
  const percentages: Record<string, string> = {};

  for (const s of splits) {
    if (splitType === 'exact') exactAmounts[s.user_id] = String(s.amount_owed);
    if (splitType === 'percentage' && expense.total_amount > 0) {
      percentages[s.user_id] = String(Math.round((s.amount_owed / expense.total_amount) * 10000) / 100);
    }
  }

  return { splitType, selected: splits.map((s) => s.user_id), exactAmounts, percentages };
}

export default function AddExpenseSheet({
  isOpen,
  onClose,
  members,
  currentUserId,
  expense,
  onSubmit,
}: AddExpenseSheetProps) {
  const isEdit = !!expense;
  // The parent remounts this sheet (via key) per expense, so initial state is enough
  const [initial] = useState(() => (expense ? initialSplitState(expense) : null));
  const [splitType, setSplitTypeState] = useState<SplitType>(initial?.splitType ?? 'equal');
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    initial?.selected ?? members.map((m) => m.id)
  );
  const [paidBy, setPaidBy] = useState(expense?.paid_by ?? currentUserId);
  const [exactAmounts, setExactAmountsState] = useState<Record<string, string>>(initial?.exactAmounts ?? {});
  const [percentages, setPercentagesState] = useState<Record<string, string>>(initial?.percentages ?? {});
  const [splitTouched, setSplitTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A receipt-item split keeps its label until someone changes the split by hand
  const keepsItemSplit = expense?.split_type === 'items' && !splitTouched;
  const setSplitType = (value: SplitType) => {
    setSplitTouched(true);
    setSplitTypeState(value);
  };
  const setExactAmounts: typeof setExactAmountsState = (value) => {
    setSplitTouched(true);
    setExactAmountsState(value);
  };
  const setPercentages: typeof setPercentagesState = (value) => {
    setSplitTouched(true);
    setPercentagesState(value);
  };

  const buildSplits = (total: number) => {
    let splits: { userId: string; amountOwed: number }[] = [];

    if (splitType === 'equal') {
      const perPerson = Math.round((total / selectedMembers.length) * 100) / 100;
      const remainder = Math.round((total - perPerson * selectedMembers.length) * 100) / 100;
      splits = selectedMembers.map((id, i) => ({
        userId: id,
        amountOwed: i === 0 ? perPerson + remainder : perPerson,
      }));
    } else if (splitType === 'exact') {
      splits = selectedMembers.map((id) => ({
        userId: id,
        amountOwed: parseDecimal(exactAmounts[id]) || 0,
      }));
    } else if (splitType === 'percentage') {
      splits = selectedMembers.map((id) => ({
        userId: id,
        amountOwed: Math.round((total * (parseDecimal(percentages[id]) || 0)) / 100 * 100) / 100,
      }));
    }

    return splits;
  };

  const formik = useFormik({
    initialValues: {
      description: expense?.description ?? '',
      totalAmount: expense ? String(expense.total_amount) : '',
    },
    validationSchema: expenseSchema,
    onSubmit: async (values) => {
      setSubmitting(true);
      setError(null);
      const total = parseDecimal(values.totalAmount);

      const failure = await onSubmit({
        description: values.description,
        totalAmount: total,
        paidBy,
        splitType: keepsItemSplit ? 'items' : splitType,
        splits: buildSplits(total),
      });

      setSubmitting(false);
      if (failure) {
        setError(failure);
        return;
      }

      if (isEdit) {
        onClose();
        return;
      }

      formik.resetForm();
      setPaidBy(currentUserId);
      setSplitType('equal');
      setSelectedMembers(members.map((m) => m.id));
      setExactAmounts({});
      setPercentages({});
      onClose();
    },
  });

  const toggleMember = (id: string) => {
    setSplitTouched(true);
    setSelectedMembers((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const totalAmount = parseDecimal(formik.values.totalAmount) || 0;
  const preview = selectedMembers.length > 0 ? buildSplits(totalAmount) : [];
  const shareOf = (id: string) => preview.find((s) => s.userId === id)?.amountOwed ?? 0;
  const assigned = Math.round(preview.reduce((sum, s) => sum + s.amountOwed, 0) * 100) / 100;
  const difference = Math.round((totalAmount - assigned) * 100) / 100;
  const amountError = formik.touched.totalAmount ? formik.errors.totalAmount : undefined;

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={isEdit ? 'Edit expense' : 'Add expense'} height="full">
      <form onSubmit={formik.handleSubmit} className="stack" noValidate>
        {error && <Notice>{error}</Notice>}

        <div>
          <label className="field__label" htmlFor="expense-amount">
            Total amount
          </label>
          <div className="amount">
            <input
              id="expense-amount"
              className="amount__input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              aria-invalid={amountError ? true : undefined}
              aria-describedby={amountError ? 'expense-amount-error' : undefined}
              {...formik.getFieldProps('totalAmount')}
              onChange={(e) => formik.setFieldValue('totalAmount', sanitizeDecimalInput(e.target.value))}
            />
            <span className="amount__unit" aria-hidden="true">€</span>
          </div>
          {amountError && (
            <p className="field__error" id="expense-amount-error">
              {amountError}
            </p>
          )}
        </div>

        <Input
          label="Description"
          placeholder="What's this for?"
          {...formik.getFieldProps('description')}
          error={formik.touched.description ? formik.errors.description : undefined}
        />

        <fieldset>
          <legend className="field__label">Paid by</legend>
          <div className="choices">
            {members.map((member) => (
              <label key={member.id} className="choice">
                <input
                  type="radio"
                  name="paidBy"
                  value={member.id}
                  checked={paidBy === member.id}
                  onChange={() => setPaidBy(member.id)}
                />
                <Avatar name={member.name} src={member.avatar_url} size="xs" />
                {member.id === currentUserId ? 'You' : member.name}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="stack stack--tight">
          <Segmented label="Split type" options={splitOptions} value={splitType} onChange={setSplitType} />

          {keepsItemSplit && (
            <p className="text-sm text-muted">
              Split by receipt item. Changing the split here saves it as exact amounts.
            </p>
          )}

          <SplitLine
            label={`Split between ${selectedMembers.length} ${selectedMembers.length === 1 ? 'person' : 'people'}`}
            parts={preview.map((s) => ({
              key: s.userId,
              value: s.amountOwed,
              tone: s.userId === currentUserId ? 'you' : undefined,
            }))}
          />

          <fieldset>
            <legend className="visually-hidden">Split between</legend>
            {members.map((member) => {
              const isSelected = selectedMembers.includes(member.id);
              return (
                <div key={member.id} className="split-row">
                  <label className="split-row__who">
                    <input
                      type="checkbox"
                      className="check"
                      checked={isSelected}
                      onChange={() => toggleMember(member.id)}
                    />
                    <Avatar name={member.name} src={member.avatar_url} size="sm" />
                    <span className="split-row__name">
                      {member.id === currentUserId ? 'You' : member.name}
                    </span>
                  </label>

                  {isSelected && splitType === 'equal' && totalAmount > 0 && (
                    <Money amount={shareOf(member.id)} />
                  )}

                  {isSelected && splitType === 'exact' && (
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0.00"
                      aria-label={`Amount for ${member.name}`}
                      value={exactAmounts[member.id] || ''}
                      onChange={(e) => {
                        const value = sanitizeDecimalInput(e.target.value);
                        setExactAmounts((prev) => ({ ...prev, [member.id]: value }));
                      }}
                      className="field__input split-row__input"
                    />
                  )}

                  {isSelected && splitType === 'percentage' && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-label={`Percentage for ${member.name}`}
                        value={percentages[member.id] || ''}
                        onChange={(e) => {
                          const value = sanitizeDecimalInput(e.target.value);
                          setPercentages((prev) => ({ ...prev, [member.id]: value }));
                        }}
                        className="field__input split-row__input"
                      />
                      <span className="text-sm text-muted">%</span>
                    </div>
                  )}
                </div>
              );
            })}
          </fieldset>

          {splitType !== 'equal' && totalAmount > 0 && (
            <p className="ledger__total" role="status">
              <span>{difference === 0 ? 'Fully assigned' : difference > 0 ? 'Left to assign' : 'Assigned too much'}</span>
              <Money amount={Math.abs(difference)} tone={difference === 0 ? undefined : 'negative'} />
            </p>
          )}
        </div>

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={submitting}
          disabled={selectedMembers.length === 0}
        >
          {isEdit ? 'Save changes' : 'Add expense'}
        </Button>
      </form>
    </BottomSheet>
  );
}
