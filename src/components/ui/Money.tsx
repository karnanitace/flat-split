import React from 'react';
import { formatCurrency } from '@/lib/balances';

interface MoneyProps {
  amount: number;
  /** Prefix + or − and colour the figure by direction. */
  signed?: boolean;
  tone?: 'positive' | 'negative' | 'muted';
  size?: 'row' | 'medium' | 'hero';
  className?: string;
}

/** Every amount in the app: one format, tabular figures, a true minus sign. */
export default function Money({ amount, signed = false, tone, size = 'row', className = '' }: MoneyProps) {
  const text = formatCurrency(Math.abs(amount));
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : '';
  const direction = tone ?? (signed && amount > 0 ? 'positive' : signed && amount < 0 ? 'negative' : undefined);
  const classes = [
    'money',
    size !== 'row' ? `money--${size}` : '',
    direction ? `money--${direction}` : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (size === 'hero') {
    const cut = text.indexOf(',');
    return (
      <span className={classes}>
        {sign}
        {text.slice(0, cut)}
        <span className="money__minor">{text.slice(cut)}</span>
      </span>
    );
  }

  // Digits stay tabular so columns align; the separators keep their natural width.
  return (
    <span className={classes}>
      {sign}
      {text.split(/([.,])/).map((part, i) =>
        i % 2 ? (
          <span key={i} className="money__sep">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </span>
  );
}
