'use client';

import React from 'react';
import Avatar from '@/components/ui/Avatar';
import Money from '@/components/ui/Money';
import { formatCurrency } from '@/lib/balances';
import { formatShortDate } from '@/lib/dates';

interface ExpenseCardProps {
  description: string;
  amount: number;
  paidByName: string;
  paidByAvatar?: string | null;
  date: string;
  splitType: string;
  yourShare?: number;
  isYouPayer: boolean;
  groupName?: string;
  /** Leave the date out when a heading above the row already gives it. */
  hideDate?: boolean;
  onClick?: () => void;
}

export default function ExpenseCard({
  description,
  amount,
  paidByName,
  paidByAvatar,
  date,
  yourShare = 0,
  isYouPayer,
  groupName,
  hideDate = false,
  onClick,
}: ExpenseCardProps) {
  const meta = [
    `${isYouPayer ? 'You' : paidByName} paid`,
    groupName,
    hideDate ? null : formatShortDate(date),
  ]
    .filter(Boolean)
    .join(', ');

  const lent = Math.round((amount - yourShare) * 100) / 100;

  const content = (
    <>
      <Avatar name={paidByName} src={paidByAvatar} size="md" />
      <span className="ledger__main">
        <span className="ledger__title">{description}</span>
        <span className="ledger__meta">{meta}</span>
      </span>
      <span className="ledger__side">
        <Money amount={amount} />
        {isYouPayer && lent > 0 && (
          <span className="ledger__note ledger__note--positive">you lent {formatCurrency(lent)}</span>
        )}
        {!isYouPayer && yourShare > 0 && (
          <span className="ledger__note ledger__note--negative">you owe {formatCurrency(yourShare)}</span>
        )}
      </span>
    </>
  );

  return (
    <li className="ledger__item">
      {onClick ? (
        <button type="button" className="ledger__row" onClick={onClick}>
          {content}
        </button>
      ) : (
        <div className="ledger__row">{content}</div>
      )}
    </li>
  );
}
