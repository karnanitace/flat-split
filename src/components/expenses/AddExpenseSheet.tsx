'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import BottomSheet from '@/components/ui/BottomSheet';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Avatar from '@/components/ui/Avatar';
import { formatCurrency } from '@/lib/balances';
import { DollarSign, FileText, Check } from 'lucide-react';

interface Member {
  id: string;
  name: string;
  avatar_url: string | null;
}

interface AddExpenseSheetProps {
  isOpen: boolean;
  onClose: () => void;
  members: Member[];
  onSubmit: (data: {
    description: string;
    totalAmount: number;
    splitType: 'equal' | 'exact' | 'percentage';
    splits: { userId: string; amountOwed: number }[];
  }) => Promise<void>;
}

const expenseSchema = Yup.object({
  description: Yup.string().required('Description is required'),
  totalAmount: Yup.number()
    .positive('Amount must be positive')
    .required('Amount is required'),
});

type SplitType = 'equal' | 'exact' | 'percentage';

export default function AddExpenseSheet({
  isOpen,
  onClose,
  members,
  onSubmit,
}: AddExpenseSheetProps) {
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    members.map((m) => m.id)
  );
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [percentages, setPercentages] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const formik = useFormik({
    initialValues: { description: '', totalAmount: '' },
    validationSchema: expenseSchema,
    onSubmit: async (values) => {
      setSubmitting(true);
      const total = parseFloat(values.totalAmount as unknown as string);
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
          amountOwed: parseFloat(exactAmounts[id] || '0'),
        }));
      } else if (splitType === 'percentage') {
        splits = selectedMembers.map((id) => ({
          userId: id,
          amountOwed: Math.round((total * parseFloat(percentages[id] || '0')) / 100 * 100) / 100,
        }));
      }

      await onSubmit({
        description: values.description,
        totalAmount: total,
        splitType,
        splits,
      });

      formik.resetForm();
      setSubmitting(false);
      onClose();
    },
  });

  const toggleMember = (id: string) => {
    setSelectedMembers((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const totalAmount = parseFloat(formik.values.totalAmount as unknown as string) || 0;
  const perPerson = selectedMembers.length > 0
    ? Math.round((totalAmount / selectedMembers.length) * 100) / 100
    : 0;

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Add Expense" height="full">
      <form onSubmit={formik.handleSubmit} className="space-y-5">
        {/* Description */}
        <Input
          label="Description"
          placeholder="What's this for?"
          icon={<FileText size={18} />}
          {...formik.getFieldProps('description')}
          error={formik.touched.description ? formik.errors.description : undefined}
        />

        {/* Amount */}
        <Input
          label="Total Amount (€)"
          type="number"
          step="0.01"
          placeholder="0.00"
          icon={<DollarSign size={18} />}
          {...formik.getFieldProps('totalAmount')}
          error={formik.touched.totalAmount ? formik.errors.totalAmount : undefined}
        />

        {/* Split Type */}
        <div>
          <label className="block text-xs font-medium mb-2 pl-1" style={{ color: 'var(--muted)' }}>
            Split Type
          </label>
          <div className="flex gap-2">
            {(['equal', 'exact', 'percentage'] as SplitType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSplitType(type)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all"
                style={{
                  background: splitType === type
                    ? 'linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))'
                    : 'var(--surface)',
                  color: splitType === type ? 'white' : 'var(--muted)',
                  border: `1px solid ${splitType === type ? 'transparent' : 'var(--border)'}`,
                }}
              >
                {type === 'equal' ? '= Equal' : type === 'exact' ? '# Exact' : '% Percent'}
              </button>
            ))}
          </div>
        </div>

        {/* Members Selection */}
        <div>
          <label className="block text-xs font-medium mb-2 pl-1" style={{ color: 'var(--muted)' }}>
            Split Between
          </label>
          <div className="space-y-2">
            {members.map((member) => {
              const isSelected = selectedMembers.includes(member.id);
              return (
                <motion.div
                  key={member.id}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => toggleMember(member.id)}
                  className="flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all"
                  style={{
                    background: isSelected ? 'rgba(108,92,231,0.08)' : 'var(--surface)',
                    border: `1px solid ${isSelected ? 'var(--color-primary)' : 'var(--border)'}`,
                  }}
                >
                  <Avatar name={member.name} src={member.avatar_url} size="sm" />
                  <span className="flex-1 text-sm font-medium" style={{ color: 'var(--text)' }}>
                    {member.name}
                  </span>

                  {/* Split details per type */}
                  {isSelected && splitType === 'equal' && totalAmount > 0 && (
                    <span className="text-xs font-semibold" style={{ color: 'var(--color-primary)' }}>
                      {formatCurrency(perPerson)}
                    </span>
                  )}

                  {isSelected && splitType === 'exact' && (
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={exactAmounts[member.id] || ''}
                      onChange={(e) => {
                        e.stopPropagation();
                        setExactAmounts((prev) => ({ ...prev, [member.id]: e.target.value }));
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-20 text-right text-sm py-1 px-2 rounded-lg outline-none"
                      style={{
                        background: 'var(--card)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                      }}
                    />
                  )}

                  {isSelected && splitType === 'percentage' && (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        placeholder="0"
                        value={percentages[member.id] || ''}
                        onChange={(e) => {
                          e.stopPropagation();
                          setPercentages((prev) => ({ ...prev, [member.id]: e.target.value }));
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-16 text-right text-sm py-1 px-2 rounded-lg outline-none"
                        style={{
                          background: 'var(--card)',
                          color: 'var(--text)',
                          border: '1px solid var(--border)',
                        }}
                      />
                      <span className="text-xs" style={{ color: 'var(--muted)' }}>%</span>
                    </div>
                  )}

                  {/* Checkbox */}
                  <div
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      background: isSelected ? 'var(--color-primary)' : 'transparent',
                      border: `2px solid ${isSelected ? 'var(--color-primary)' : 'var(--border)'}`,
                    }}
                  >
                    {isSelected && <Check size={12} className="text-white" />}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Submit */}
        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={submitting}
          disabled={selectedMembers.length === 0}
        >
          Add Expense
        </Button>
      </form>
    </BottomSheet>
  );
}
