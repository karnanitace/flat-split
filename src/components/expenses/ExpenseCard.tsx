'use client';

import React from 'react';
import { motion } from 'framer-motion';
import Avatar from '@/components/ui/Avatar';
import { formatCurrency } from '@/lib/balances';
import { Receipt } from 'lucide-react';

interface ExpenseCardProps {
  description: string;
  amount: number;
  paidByName: string;
  paidByAvatar?: string | null;
  date: string;
  splitType: string;
  yourShare?: number;
  isYouPayer: boolean;
  onClick?: () => void;
}

export default function ExpenseCard({
  description,
  amount,
  paidByName,
  paidByAvatar,
  date,
  splitType,
  yourShare = 0,
  isYouPayer,
  onClick,
}: ExpenseCardProps) {
  const formattedDate = new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      whileTap={{ scale: 0.98 }}
      className="flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition-colors"
      style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
      onClick={onClick}
    >
      {/* Icon */}
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: 'rgba(108,92,231,0.1)' }}
      >
        <Receipt size={18} style={{ color: 'var(--color-primary)' }} />
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
          {description}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <Avatar name={paidByName} src={paidByAvatar} size="sm" className="!w-4 !h-4 !text-[8px]" />
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            {paidByName} paid · {formattedDate}
          </span>
        </div>
      </div>

      {/* Amount */}
      <div className="text-right shrink-0">
        <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>
          {formatCurrency(amount)}
        </p>
        {yourShare > 0 && (
          <p
            className="text-[10px] font-medium"
            style={{ color: isYouPayer ? 'var(--color-success)' : 'var(--color-danger)' }}
          >
            {isYouPayer ? `you lent ${formatCurrency(amount - yourShare)}` : `you owe ${formatCurrency(yourShare)}`}
          </p>
        )}
      </div>
    </motion.div>
  );
}
