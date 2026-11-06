'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { processReceipt } from '@/app/actions/ocr';
import { createExpense } from '@/app/actions/expenses';
import BillUploader from '@/components/scanner/BillUploader';
import ParsedItemsList from '@/components/scanner/ParsedItemsList';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Money from '@/components/ui/Money';
import Notice from '@/components/ui/Notice';
import type { ParsedReceipt } from '@/app/actions/ocr';
import type { ParsedItem } from '@/lib/receiptSplit';
import { Check } from 'lucide-react';
import Link from 'next/link';

type Step = 'upload' | 'processing' | 'results' | 'select-group' | 'done';

export default function ScanPage() {
  const { user } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const [step, setStep] = useState<Step>('upload');
  const [receipt, setReceipt] = useState<ParsedReceipt | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    const fetchGroups = async () => {
      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id, groups(id, name)')
        .eq('user_id', user.id);

      setGroups((memberships || []).map((m: any) => m.groups));
    };
    fetchGroups();
  }, [user, supabase]);

  const handleUpload = async (file: File) => {
    setStep('processing');
    setError(null);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('receipt', file);

      const result = await processReceipt(formData);

      if (result.error && !result.data) {
        setError(result.error);
        setStep('upload');
        setLoading(false);
        return;
      }

      if (result.data) {
        setReceipt(result.data);
        setReceiptUrl(result.receiptUrl);
        if (result.error) {
          setError(result.error);
        }
        setStep('select-group');
      }
    } catch (err) {
      console.error('Scan error:', err);
      setError('Failed to process the receipt. Please try again.');
      setStep('upload');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectGroup = async (groupId: string) => {
    setSelectedGroup(groupId);

    // Fetch group members (can't join profiles — FK points to auth.users)
    const { data: memberData } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', groupId);

    const memberIds = (memberData || []).map((m: any) => m.user_id);

    if (memberIds.length > 0) {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, name, avatar_url')
        .in('id', memberIds);

      setMembers(
        (profilesData || []).map((p: any) => ({
          id: p.id,
          name: p.name || 'Unknown',
          avatar_url: p.avatar_url,
        }))
      );
    } else {
      setMembers([]);
    }

    setStep('results');
  };

  const handleSplitSubmit = async (data: {
    splitType: 'equal' | 'items';
    splits: { userId: string; amountOwed: number }[];
    items: ParsedItem[];
    paidBy: string;
  }) => {
    if (!selectedGroup || !receipt) return;

    const result = await createExpense({
      groupId: selectedGroup,
      description: receipt.storeName
        ? `${receipt.storeName} receipt`
        : 'Scanned receipt',
      totalAmount: receipt.total || 0,
      paidBy: data.paidBy,
      splitType: data.splitType,
      splits: data.splits,
      receiptUrl: receiptUrl || undefined,
      storeName: receipt.storeName || undefined,
      items: data.items.map((item) => ({
        itemName: item.name,
        price: item.price,
        quantity: item.quantity,
      })),
    });

    if (result.error) {
      setError(result.error);
      return;
    }

    setError(null);
    setStep('done');
  };

  const reset = () => {
    setStep('upload');
    setReceipt(null);
    setReceiptUrl(null);
    setError(null);
    setSelectedGroup(null);
    setMembers([]);
  };

  return (
    <div className="page page--narrow">
      <PageHeader title="Scan receipt" subtitle="Upload a receipt to automatically extract items & prices" />

      {error && <Notice>{error}</Notice>}

      {step === 'upload' && <BillUploader onUpload={handleUpload} loading={loading} />}

      {step === 'processing' && (
        <div className="stack stack--tight" aria-live="polite">
          <LoadingSpinner size={28} />
          <h2>Analyzing receipt…</h2>
          <p className="text-sm text-muted">AI is reading your receipt, this takes a few seconds.</p>
        </div>
      )}

      {step === 'select-group' && receipt && (
        <div className="stack">
          <Card>
            <p className="text-sm text-ink-2">
              {receipt.storeName || 'Receipt'} scanned, {receipt.items.filter((item) => item.kind === 'item').length} items
            </p>
            <Money amount={receipt.total || 0} size="medium" />
          </Card>

          <section className="stack stack--tight" aria-labelledby="scan-groups">
            <div className="section-head">
              <h2 id="scan-groups">Select a group to split with</h2>
            </div>

            {groups.length === 0 ? (
              <EmptyState
                title="No groups yet"
                body="Create a group first to split this receipt."
                action={
                  <Link href="/groups/new" className="link">
                    Create group
                  </Link>
                }
              />
            ) : (
              <ul className="ledger">
                {groups.map((group: any) => (
                  <li key={group.id} className="ledger__item">
                    <button type="button" className="ledger__row" onClick={() => handleSelectGroup(group.id)}>
                      <span className="ledger__main">
                        <span className="ledger__title">{group.name}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {step === 'results' && receipt && user && (
        <ParsedItemsList
          items={receipt.items}
          total={receipt.total || 0}
          storeName={receipt.storeName}
          members={members}
          currentUserId={user.id}
          onSubmit={handleSplitSubmit}
        />
      )}

      {step === 'done' && (
        <div className="empty" role="status">
          <span className="ledger__glyph">
            <Check size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h2>Bill split</h2>
          <p className="empty__body">Everyone&apos;s shares have been recorded.</p>
          <Button onClick={reset}>Scan another receipt</Button>
        </div>
      )}
    </div>
  );
}
