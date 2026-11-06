'use client';

import React from 'react';
import Money from '@/components/ui/Money';
import SplitLine from '@/components/ui/SplitLine';
import { formatCurrency } from '@/lib/balances';

interface BalanceSummaryProps {
  owed: number;
  owing: number;
  label?: string;
}

export default function BalanceSummary({ owed, owing, label = 'Overall balance' }: BalanceSummaryProps) {
  const net = owed - owing;

  return (
    <section className="statement" aria-label={label}>
      <div className="statement__grid">
        <div>
          <p className="statement__label">{label}</p>
          <Money amount={net} signed size="hero" />
        </div>
        <dl className="statement__metrics">
          <div className="statement__metric">
            <dt className="statement__metric-label">You are owed</dt>
            <dd className="m-0">
              <Money amount={owed} size="medium" tone={owed > 0 ? 'positive' : undefined} />
            </dd>
          </div>
          <div className="statement__metric">
            <dt className="statement__metric-label">You owe</dt>
            <dd className="m-0">
              <Money amount={owing} size="medium" tone={owing > 0 ? 'negative' : undefined} />
            </dd>
          </div>
        </dl>
      </div>
      <SplitLine
        className="statement__line"
        label={`You are owed ${formatCurrency(owed)} and you owe ${formatCurrency(owing)}`}
        parts={[
          { key: 'owed', value: owed, tone: 'positive' },
          { key: 'owing', value: owing, tone: 'negative' },
        ]}
      />
    </section>
  );
}
