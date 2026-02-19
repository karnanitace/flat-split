'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { processReceipt } from '@/app/actions/ocr';
import { createExpense } from '@/app/actions/expenses';
import BillUploader from '@/components/scanner/BillUploader';
import ParsedItemsList from '@/components/scanner/ParsedItemsList';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import type { ParsedReceipt, ParsedItem } from '@/app/actions/ocr';
import { ScanLine, AlertCircle, CheckCircle } from 'lucide-react';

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
  }) => {
    if (!selectedGroup || !receipt) return;

    await createExpense({
      groupId: selectedGroup,
      description: receipt.storeName
        ? `${receipt.storeName} receipt`
        : 'Scanned receipt',
      totalAmount: receipt.total || 0,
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
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text)' }}>
          <ScanLine size={22} style={{ color: 'var(--color-primary)' }} />
          Scan Receipt
        </h1>
        <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
          Upload a receipt to automatically extract items &amp; prices
        </p>
      </div>

      {/* Error */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 p-3 rounded-xl"
          style={{ background: 'rgba(255,107,107,0.1)' }}
        >
          <AlertCircle size={16} style={{ color: 'var(--color-danger)' }} />
          <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{error}</p>
        </motion.div>
      )}

      <AnimatePresence mode="wait">
        {/* Step 1: Upload */}
        {step === 'upload' && (
          <motion.div
            key="upload"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <BillUploader onUpload={handleUpload} loading={loading} />
          </motion.div>
        )}

        {/* Step 2: Processing */}
        {step === 'processing' && (
          <motion.div
            key="processing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-center py-12"
          >
            <LoadingSpinner size={48} />
            <h3 className="text-lg font-bold mt-4 mb-1" style={{ color: 'var(--text)' }}>
              Analyzing Receipt...
            </h3>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              AI is reading your receipt — this takes a few seconds
            </p>
          </motion.div>
        )}

        {/* Step 3: Select Group */}
        {step === 'select-group' && receipt && (
          <motion.div
            key="select-group"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-4"
          >
            <Card>
              <div className="text-center">
                <CheckCircle size={32} className="mx-auto" style={{ color: 'var(--color-success)' }} />
                <h3 className="font-bold mt-2" style={{ color: 'var(--text)' }}>
                  Receipt Scanned!
                </h3>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {receipt.items.length} items · Total: €{receipt.total?.toFixed(2)}
                  {receipt.storeName && ` · ${receipt.storeName}`}
                </p>
              </div>
            </Card>

            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              Select a group to split with:
            </h3>

            {groups.length === 0 ? (
              <Card>
                <p className="text-sm text-center py-3" style={{ color: 'var(--muted)' }}>
                  Create a group first to split this receipt
                </p>
              </Card>
            ) : (
              <div className="space-y-2">
                {groups.map((group: any) => (
                  <Card key={group.id} onClick={() => handleSelectGroup(group.id)}>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                      {group.name}
                    </p>
                  </Card>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {/* Step 4: Split Items */}
        {step === 'results' && receipt && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <ParsedItemsList
              items={receipt.items}
              total={receipt.total || 0}
              storeName={receipt.storeName}
              members={members}
              onSubmit={handleSplitSubmit}
            />
          </motion.div>
        )}

        {/* Step 5: Done */}
        {step === 'done' && (
          <motion.div
            key="done"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-12"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 15 }}
              className="w-20 h-20 rounded-full mx-auto mb-4 flex items-center justify-center"
              style={{ background: 'rgba(0,184,148,0.1)' }}
            >
              <CheckCircle size={40} style={{ color: 'var(--color-success)' }} />
            </motion.div>
            <h3 className="text-xl font-bold mb-1" style={{ color: 'var(--text)' }}>
              Bill Split! 🎉
            </h3>
            <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>
              Everyone&apos;s shares have been recorded
            </p>
            <Button onClick={reset}>Scan Another Receipt</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
