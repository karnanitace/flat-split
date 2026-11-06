'use client';

import React, { useState } from 'react';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Money from '@/components/ui/Money';
import Notice from '@/components/ui/Notice';
import SplitLine from '@/components/ui/SplitLine';
import { formatCurrency } from '@/lib/balances';
import {
  computeSplit,
  resolveAssignments,
  unitsLeft,
  type LineAssignment,
  type ParsedItem,
  type SplitMode,
} from '@/lib/receiptSplit';
import { Users, List, ArrowLeft, Minus, Plus } from 'lucide-react';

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
  currentUserId: string;
  onSubmit: (data: {
    splitType: 'equal' | 'items';
    splits: { userId: string; amountOwed: number }[];
    items: ParsedItem[];
    paidBy: string;
  }) => Promise<void>;
}

const kindLabels: Partial<Record<ParsedItem['kind'], string>> = {
  deposit: 'Pfand',
  refund: 'Pfand refund',
  discount: 'Discount',
  adjustment: "Doesn't match any line on the receipt",
};

const iconProps = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;

function lineMeta(item: ParsedItem): string | null {
  const count = item.detail ?? (item.quantity > 1 ? `Qty: ${item.quantity}` : null);
  return [kindLabels[item.kind], count].filter(Boolean).join(' · ') || null;
}

const isEmptyAssignment = (assignment: LineAssignment) =>
  (assignment.type === 'even' && assignment.people.length === 0) ||
  (assignment.type === 'units' && Object.values(assignment.units).every((units) => units === 0));

interface LineControlProps {
  item: ParsedItem;
  linkedName: string | null;
  assignment: LineAssignment;
  members: Member[];
  /** Pass null to go back to the default for this line. */
  onChange: (assignment: LineAssignment | null) => void;
  onDetach: () => void;
  canReset: boolean;
}

function LineControl({ item, linkedName, assignment, members, onChange, onDetach, canReset }: LineControlProps) {
  if (assignment.type === 'follow') {
    return (
      <div className="item-assign item-assign--note">
        <span className="text-sm text-muted">Follows {linkedName}</span>
        {item.kind === 'deposit' && (
          <button type="button" className="link" onClick={onDetach}>
            Someone else keeps the bottle
          </button>
        )}
      </div>
    );
  }

  if (assignment.type === 'proportional') {
    return (
      <div className="item-assign item-assign--note">
        <span className="text-sm text-muted">Shared by what each person bought</span>
        <button type="button" className="link" onClick={() => onChange({ type: 'even', people: [] })}>
          Give it to someone
        </button>
      </div>
    );
  }

  if (assignment.type === 'units') {
    const left = unitsLeft(item, assignment);
    const setUnits = (id: string, units: number) =>
      onChange({ type: 'units', units: { ...assignment.units, [id]: units } });

    return (
      <div className="unit-assign">
        {members.map((member) => {
          const units = assignment.units[member.id] || 0;
          return (
            <div key={member.id} className="unit-assign__row">
              <Avatar name={member.name} src={member.avatar_url} size="xs" />
              <span className="unit-assign__name">{member.name}</span>
              <button
                type="button"
                className="unit-assign__btn"
                aria-label={`One less ${item.name} for ${member.name}`}
                disabled={units === 0}
                onClick={() => setUnits(member.id, units - 1)}
              >
                <Minus {...iconProps} />
              </button>
              <span className="unit-assign__count money" aria-live="polite">
                {units}
              </span>
              <button
                type="button"
                className="unit-assign__btn"
                aria-label={`One more ${item.name} for ${member.name}`}
                disabled={left === 0}
                onClick={() => setUnits(member.id, units + 1)}
              >
                <Plus {...iconProps} />
              </button>
            </div>
          );
        })}
        <div className="item-assign item-assign--note">
          <span className="text-sm text-muted">{left > 0 ? `${left} of ${item.quantity} left` : 'All assigned'}</span>
          <button type="button" className="link" onClick={() => onChange({ type: 'even', people: [] })}>
            Share evenly instead
          </button>
          {canReset && (
            <button type="button" className="link" onClick={() => onChange(null)}>
              Follow {linkedName}
            </button>
          )}
        </div>
      </div>
    );
  }

  const togglePerson = (id: string) =>
    onChange({
      type: 'even',
      people: assignment.people.includes(id)
        ? assignment.people.filter((person) => person !== id)
        : [...assignment.people, id],
    });

  return (
    <>
      <div className="item-assign">
        {members.map((member) => (
          <button
            key={member.id}
            type="button"
            className="item-assign__btn"
            aria-pressed={assignment.people.includes(member.id)}
            aria-label={`${member.name} shares ${item.name}`}
            onClick={() => togglePerson(member.id)}
          >
            <Avatar name={member.name} src={member.avatar_url} size="sm" />
          </button>
        ))}
      </div>
      {(item.quantity > 1 || item.kind === 'adjustment' || item.kind === 'discount' || canReset) && (
        <div className="item-assign item-assign--note">
          {item.quantity > 1 && (
            <button type="button" className="link" onClick={() => onChange({ type: 'units', units: {} })}>
              Count pieces per person
            </button>
          )}
          {(item.kind === 'adjustment' || (item.kind === 'discount' && item.linkedTo === null)) && (
            <button type="button" className="link" onClick={() => onChange({ type: 'proportional' })}>
              Share by what each person bought
            </button>
          )}
          {canReset && (
            <button type="button" className="link" onClick={() => onChange(null)}>
              Follow {linkedName}
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default function ParsedItemsList({
  items,
  total,
  storeName,
  members,
  currentUserId,
  onSubmit,
}: ParsedItemsListProps) {
  const [mode, setMode] = useState<SplitMode | null>(null);
  const [paidBy, setPaidBy] = useState(currentUserId);
  const [selectedFriends, setSelectedFriends] = useState<string[]>(members.map((m) => m.id));
  // Only what the user changed, by line index. Everything else uses the line's default.
  const [overrides, setOverrides] = useState<Record<number, LineAssignment>>({});
  const [submitting, setSubmitting] = useState(false);

  const assignments = resolveAssignments(items, overrides, {
    mode: mode ?? 'select',
    payerId: paidBy,
    selected: selectedFriends,
  });
  const { shares, unassigned } = computeSplit(items, assignments);

  const shareOf = (id: string) => shares.find((share) => share.userId === id);
  const refunds = -items.filter((item) => item.kind === 'refund').reduce((sum, item) => sum + item.price, 0);
  const productCount = items.filter((item) => item.kind === 'item').length;

  // Adjustments are left out: a gap in the receipt needs a person to decide.
  const fillable = unassigned.filter(
    (index) => items[index].kind !== 'adjustment' && isEmptyAssignment(assignments[index])
  );

  const setOverride = (index: number, assignment: LineAssignment | null) => {
    setOverrides((prev) => {
      const next = { ...prev };
      if (assignment) next[index] = assignment;
      else delete next[index];
      return next;
    });
  };

  /** Starts a deposit off from its product, so only the bottles that moved need changing. */
  const detachDeposit = (index: number) => {
    const item = items[index];
    const parent = item.linkedTo === null ? null : assignments[item.linkedTo];

    if (parent?.type === 'units' && items[item.linkedTo!].quantity === item.quantity) {
      setOverride(index, parent);
    } else if (item.quantity > 1) {
      setOverride(index, { type: 'units', units: {} });
    } else {
      setOverride(index, { type: 'even', people: [] });
    }
  };

  const fillRemaining = () => {
    setOverrides((prev) => {
      const next = { ...prev };
      fillable.forEach((index) => {
        next[index] = { type: 'even', people: members.map((m) => m.id) };
      });
      return next;
    });
  };

  const toggleFriend = (id: string) => {
    setSelectedFriends((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]));
  };

  const handleSubmit = async () => {
    setSubmitting(true);

    const isEqual =
      mode === 'all' && Object.keys(overrides).length === 0 && !items.some((item) => item.kind === 'refund');

    await onSubmit({
      splitType: isEqual ? 'equal' : 'items',
      splits: shares
        .filter((share) => share.amount !== 0)
        .map((share) => ({ userId: share.userId, amountOwed: share.amount })),
      items,
      paidBy,
    });

    setSubmitting(false);
  };

  const showsControl = (item: ParsedItem) => mode === 'select' || (mode === 'all' && item.kind !== 'item');

  return (
    <div className="stack">
      <header>
        {storeName && <p className="statement__label">{storeName}</p>}
        <Money amount={total} size="hero" />
        <p className="mt-1 text-sm text-muted">
          {productCount} items detected
          {refunds > 0 && `, split on ${formatCurrency(total + refunds)} before the ${formatCurrency(refunds)} refund`}
        </p>
      </header>

      <section className="stack stack--tight" aria-labelledby="scan-payer">
        <h2 id="scan-payer" className="text-sm text-ink-2">
          Who paid?
        </h2>
        <div className="choices">
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              className="choice"
              aria-pressed={paidBy === member.id}
              onClick={() => setPaidBy(member.id)}
            >
              <Avatar name={member.name} src={member.avatar_url} size="xs" />
              {member.name}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Receipt items">
        <ul className="ledger border-t border-ink">
          {items.map((item, index) => {
            const meta = lineMeta(item);
            const linkedName = item.linkedTo === null ? null : items[item.linkedTo].name;

            return (
              <li key={index} className="ledger__item">
                <div className="ledger__row">
                  <span className="ledger__main">
                    <span className="ledger__title">{item.name}</span>
                    {meta && <span className="ledger__meta">{meta}</span>}
                  </span>
                  <Money amount={item.price} />
                </div>

                {showsControl(item) && (
                  <LineControl
                    item={item}
                    linkedName={linkedName}
                    assignment={assignments[index]}
                    members={members}
                    onChange={(assignment) => setOverride(index, assignment)}
                    onDetach={() => detachDeposit(index)}
                    canReset={item.kind === 'deposit' && item.linkedTo !== null}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <div className="ledger__total">
          <span>Total paid</span>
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

      {mode !== null && (
        <div className="stack stack--tight">
          {mode === 'all' ? (
            <>
              <p className="text-sm text-ink-2">Split items equally between:</p>
              <div className="choices">
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    className="choice"
                    aria-pressed={selectedFriends.includes(member.id)}
                    onClick={() => toggleFriend(member.id)}
                  >
                    <Avatar name={member.name} src={member.avatar_url} size="xs" />
                    {member.name}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-ink-2">Assign each item above. Per-person totals:</p>
          )}

          <SplitLine
            label="Each person's share of the receipt"
            parts={shares.map((share) => ({ key: share.userId, value: share.amount }))}
          />

          <ul className="ledger">
            {members.map((member) => {
              const share = shareOf(member.id);
              const notes = [
                share?.deposit ? `incl. ${formatCurrency(share.deposit)} Pfand` : null,
                share?.refund ? `after ${formatCurrency(share.refund)} refund` : null,
              ].filter(Boolean);

              return (
                <li key={member.id} className="ledger__item">
                  <div className="ledger__row">
                    <Avatar name={member.name} src={member.avatar_url} size="sm" />
                    <span className="ledger__main">
                      <span className="ledger__title">{member.name}</span>
                      {notes.length > 0 && <span className="ledger__meta">{notes.join(', ')}</span>}
                    </span>
                    <Money amount={share?.amount ?? 0} tone={share?.amount ? undefined : 'muted'} />
                  </div>
                </li>
              );
            })}
          </ul>

          {unassigned.length > 0 && (
            <Notice>
              {unassigned.length === 1
                ? '1 line still needs someone assigned.'
                : `${unassigned.length} lines still need someone assigned.`}
            </Notice>
          )}

          {fillable.length > 0 && (
            <Button variant="secondary" fullWidth onClick={fillRemaining}>
              Split the rest equally
            </Button>
          )}

          <Button
            fullWidth
            size="lg"
            loading={submitting}
            disabled={unassigned.length > 0 || shares.length === 0}
            onClick={handleSubmit}
          >
            Confirm split
          </Button>

          <Button variant="ghost" fullWidth onClick={() => setMode(null)}>
            <ArrowLeft {...iconProps} />
            Back to options
          </Button>
        </div>
      )}
    </div>
  );
}
