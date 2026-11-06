'use client';

import React, { useState } from 'react';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Money from '@/components/ui/Money';
import SplitLine from '@/components/ui/SplitLine';
import { formatCurrency } from '@/lib/balances';
import { Users, List, ArrowLeft } from 'lucide-react';
import type { ParsedItem } from '@/app/actions/ocr';

interface Member {
  id: string;
  name: string;
  avatar_url: string | null;
}

interface ParsedItemsListProps {
  items: ParsedItem[];
  total: number;
  storeName: string | null;
  members: Member[];
  onSubmit: (data: {
    splitType: 'equal' | 'items';
    splits: { userId: string; amountOwed: number }[];
    items: ParsedItem[];
  }) => Promise<void>;
}

type SplitMode = 'all' | 'select';

export default function ParsedItemsList({
  items,
  total,
  storeName,
  members,
  onSubmit,
}: ParsedItemsListProps) {
  const [mode, setMode] = useState<SplitMode | null>(null);
  const [selectedFriends, setSelectedFriends] = useState<string[]>(
    members.map((m) => m.id)
  );
  // Map item index → array of assigned user IDs
  const [itemAssignments, setItemAssignments] = useState<Record<number, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  const toggleFriend = (id: string) => {
    setSelectedFriends((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
    );
  };

  const toggleItemAssignment = (itemIndex: number, userId: string) => {
    setItemAssignments((prev) => {
      const current = prev[itemIndex] || [];
      const updated = current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId];
      return { ...prev, [itemIndex]: updated };
    });
  };

  // Calculate per-person totals for item selection mode
  const perPersonTotals = new Map<string, number>();
  if (mode === 'select') {
    items.forEach((item, index) => {
      const assignees = itemAssignments[index] || [];
      if (assignees.length > 0) {
        const share = item.price / assignees.length;
        assignees.forEach((userId) => {
          perPersonTotals.set(userId, (perPersonTotals.get(userId) || 0) + share);
        });
      }
    });
  }

  const handleSubmit = async () => {
    setSubmitting(true);

    if (mode === 'all') {
      const perPerson = Math.round((total / selectedFriends.length) * 100) / 100;
      const remainder = Math.round((total - perPerson * selectedFriends.length) * 100) / 100;
      const splits = selectedFriends.map((id, i) => ({
        userId: id,
        amountOwed: i === 0 ? perPerson + remainder : perPerson,
      }));
      await onSubmit({ splitType: 'equal', splits, items });
    } else if (mode === 'select') {
      const splits: { userId: string; amountOwed: number }[] = [];
      perPersonTotals.forEach((amount, userId) => {
        splits.push({ userId, amountOwed: Math.round(amount * 100) / 100 });
      });
      await onSubmit({ splitType: 'items', splits, items });
    }

    setSubmitting(false);
  };

  const iconProps = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;
  const shares =
    mode === 'select'
      ? members.map((m) => ({ key: m.id, value: perPersonTotals.get(m.id) || 0 }))
      : selectedFriends.map((id) => ({ key: id, value: 1 }));

  return (
    <div className="stack">
      <header>
        {storeName && <p className="statement__label">{storeName}</p>}
        <Money amount={total} size="hero" />
        <p className="mt-1 text-sm text-muted">{items.length} items detected</p>
      </header>

      <section aria-label="Receipt items">
        <ul className="ledger border-t border-ink">
          {items.map((item, index) => (
            <li key={index} className="ledger__item">
              <div className="ledger__row">
                <span className="ledger__main">
                  <span className="ledger__title">{item.name}</span>
                  {item.quantity > 1 && <span className="ledger__meta">Qty: {item.quantity}</span>}
                </span>
                <Money amount={item.price} />
              </div>

              {mode === 'select' && (
                <div className="item-assign">
                  {members.map((member) => {
                    const isAssigned = (itemAssignments[index] || []).includes(member.id);
                    return (
                      <button
                        key={member.id}
                        type="button"
                        className="item-assign__btn"
                        aria-pressed={isAssigned}
                        aria-label={`${member.name} shares ${item.name}`}
                        onClick={() => toggleItemAssignment(index, member.id)}
                      >
                        <Avatar name={member.name} src={member.avatar_url} size="sm" />
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="ledger__total">
          <span>Total</span>
          <Money amount={total} />
        </div>
      </section>

      {mode === null && (
        <div className="stack stack--tight">
          <Button fullWidth size="lg" onClick={() => setMode('all')}>
            <Users {...iconProps} />
            Split all equally
          </Button>
          <Button variant="secondary" fullWidth size="lg" onClick={() => setMode('select')}>
            <List {...iconProps} />
            Select items per person
          </Button>
        </div>
      )}

      {mode === 'all' && (
        <div className="stack stack--tight">
          <p className="text-sm text-ink-2">Split equally between:</p>
          <SplitLine label={`Split between ${selectedFriends.length} people`} parts={shares} />
          <div className="choices">
            {members.map((member) => {
              const isSelected = selectedFriends.includes(member.id);
              return (
                <button
                  key={member.id}
                  type="button"
                  className="choice"
                  aria-pressed={isSelected}
                  onClick={() => toggleFriend(member.id)}
                >
                  <Avatar name={member.name} src={member.avatar_url} size="xs" />
                  {member.name}
                  {isSelected && (
                    <span className="money">{formatCurrency(total / selectedFriends.length)}</span>
                  )}
                </button>
              );
            })}
          </div>

          <Button
            fullWidth
            size="lg"
            loading={submitting}
            disabled={selectedFriends.length === 0}
            onClick={handleSubmit}
          >
            Confirm split
          </Button>
        </div>
      )}

      {mode === 'select' && (
        <div className="stack stack--tight">
          <p className="text-sm text-ink-2">Tap member avatars on items to assign. Per-person totals:</p>
          <SplitLine label="Each person's share of the assigned items" parts={shares} />
          <ul className="ledger">
            {members.map((member) => {
              const memberTotal = perPersonTotals.get(member.id) || 0;
              return (
                <li key={member.id} className="ledger__item">
                  <div className="ledger__row">
                    <Avatar name={member.name} src={member.avatar_url} size="sm" />
                    <span className="ledger__main">
                      <span className="ledger__title">{member.name}</span>
                    </span>
                    <Money
                      amount={Math.round(memberTotal * 100) / 100}
                      tone={memberTotal > 0 ? undefined : 'muted'}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <Button
            fullWidth
            size="lg"
            loading={submitting}
            disabled={perPersonTotals.size === 0}
            onClick={handleSubmit}
          >
            Confirm split
          </Button>
        </div>
      )}

      {mode !== null && (
        <Button variant="ghost" fullWidth onClick={() => setMode(null)}>
          <ArrowLeft {...iconProps} />
          Back to options
        </Button>
      )}
    </div>
  );
}
