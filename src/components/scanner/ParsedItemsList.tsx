'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import { formatCurrency } from '@/lib/balances';
import { Check, Users, List } from 'lucide-react';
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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="text-center">
        {storeName && (
          <p className="text-xs font-medium mb-1" style={{ color: 'var(--color-primary)' }}>
            {storeName}
          </p>
        )}
        <h3 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
          {formatCurrency(total)}
        </h3>
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          {items.length} items detected
        </p>
      </div>

      {/* Items List */}
      <div className="space-y-1.5">
        {items.map((item, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className="flex items-center justify-between p-3 rounded-xl"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate" style={{ color: 'var(--text)' }}>
                {item.name}
              </p>
              {item.quantity > 1 && (
                <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                  Qty: {item.quantity}
                </p>
              )}
            </div>
            <span className="text-sm font-bold ml-2" style={{ color: 'var(--text)' }}>
              {formatCurrency(item.price)}
            </span>

            {/* Item assignment (only in select mode) */}
            {mode === 'select' && (
              <div className="flex gap-1 ml-2">
                {members.map((member) => {
                  const isAssigned = (itemAssignments[index] || []).includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleItemAssignment(index, member.id)}
                      className="relative"
                    >
                      <Avatar
                        name={member.name}
                        src={member.avatar_url}
                        size="sm"
                        className={`!w-6 !h-6 !text-[8px] transition-all ${
                          isAssigned ? 'ring-2 ring-[var(--color-primary)]' : 'opacity-30'
                        }`}
                      />
                      {isAssigned && (
                        <div
                          className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full flex items-center justify-center"
                          style={{ background: 'var(--color-primary)' }}
                        >
                          <Check size={8} className="text-white" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Mode Selection */}
      {mode === null && (
        <div className="space-y-2 pt-2">
          <Button
            fullWidth
            size="lg"
            onClick={() => setMode('all')}
          >
            <Users size={18} />
            Split All Equally
          </Button>
          <Button
            variant="secondary"
            fullWidth
            size="lg"
            onClick={() => setMode('select')}
          >
            <List size={18} />
            Select Items Per Person
          </Button>
        </div>
      )}

      {/* All mode - friend selection */}
      <AnimatePresence>
        {mode === 'all' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-3"
          >
            <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Split equally between:
            </p>
            <div className="flex flex-wrap gap-2">
              {members.map((member) => {
                const isSelected = selectedFriends.includes(member.id);
                return (
                  <motion.button
                    key={member.id}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => toggleFriend(member.id)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl transition-all"
                    style={{
                      background: isSelected ? 'rgba(108,92,231,0.1)' : 'var(--surface)',
                      border: `1px solid ${isSelected ? 'var(--color-primary)' : 'var(--border)'}`,
                    }}
                  >
                    <Avatar name={member.name} src={member.avatar_url} size="sm" className="!w-6 !h-6 !text-[8px]" />
                    <span className="text-xs font-medium" style={{ color: 'var(--text)' }}>
                      {member.name}
                    </span>
                    {isSelected && selectedFriends.length > 0 && (
                      <span className="text-[10px] font-bold" style={{ color: 'var(--color-primary)' }}>
                        {formatCurrency(total / selectedFriends.length)}
                      </span>
                    )}
                  </motion.button>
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
              Confirm Split
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Select mode - per person totals */}
      <AnimatePresence>
        {mode === 'select' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-3"
          >
            <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Tap member avatars on items to assign. Per-person totals:
            </p>
            <div className="space-y-2">
              {members.map((member) => {
                const memberTotal = perPersonTotals.get(member.id) || 0;
                return (
                  <div
                    key={member.id}
                    className="flex items-center gap-3 p-3 rounded-xl"
                    style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    <Avatar name={member.name} src={member.avatar_url} size="sm" />
                    <span className="flex-1 text-sm font-medium" style={{ color: 'var(--text)' }}>
                      {member.name}
                    </span>
                    <span
                      className="text-sm font-bold"
                      style={{ color: memberTotal > 0 ? 'var(--color-primary)' : 'var(--muted)' }}
                    >
                      {formatCurrency(Math.round(memberTotal * 100) / 100)}
                    </span>
                  </div>
                );
              })}
            </div>

            <Button
              fullWidth
              size="lg"
              loading={submitting}
              disabled={perPersonTotals.size === 0}
              onClick={handleSubmit}
            >
              Confirm Split
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Back button */}
      {mode !== null && (
        <Button
          variant="ghost"
          fullWidth
          onClick={() => setMode(null)}
        >
          ← Back to options
        </Button>
      )}
    </div>
  );
}
