'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { createExpense, settleDebt } from '@/app/actions/expenses';
import { calculateBalances, simplifyDebts, getUserBalance, formatCurrency } from '@/lib/balances';
import BalanceSummary from '@/components/dashboard/BalanceSummary';
import ExpenseCard from '@/components/expenses/ExpenseCard';
import AddExpenseSheet from '@/components/expenses/AddExpenseSheet';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import BottomSheet from '@/components/ui/BottomSheet';
import {
  Plus,
  ArrowLeft,
  Settings,
  ArrowRightLeft,
  Copy,
  Check,
} from 'lucide-react';
import Link from 'next/link';

export default function GroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const supabase = useMemo(() => createClient(), []);

  const [group, setGroup] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [debts, setDebts] = useState<any[]>([]);
  const [userBalance, setUserBalance] = useState({ owed: 0, owing: 0 });
  const [loading, setLoading] = useState(true);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showSettleSheet, setShowSettleSheet] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeTab, setActiveTab] = useState<'expenses' | 'balances'>('expenses');

  const fetchData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    // Fetch group
    const { data: groupData } = await supabase
      .from('groups')
      .select('*')
      .eq('id', id)
      .single();
    setGroup(groupData);

    // Fetch members (FK points to auth.users, not profiles, so we can't join directly)
    const { data: memberData, error: memberError } = await supabase
      .from('group_members')
      .select('user_id, role')
      .eq('group_id', id);

    if (memberError) {
      console.error('Error fetching members:', memberError);
    }

    // Fetch profiles for those members
    const memberIds = (memberData || []).map((m: any) => m.user_id);
    let profilesMap: Record<string, any> = {};

    if (memberIds.length > 0) {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, name, email, avatar_url')
        .in('id', memberIds);

      profilesMap = (profilesData || []).reduce((acc: any, p: any) => {
        acc[p.id] = p;
        return acc;
      }, {});
    }

    const formattedMembers = (memberData || []).map((m: any) => {
      const profile = profilesMap[m.user_id] || {};
      return {
        id: m.user_id,
        name: profile.name || 'Unknown',
        email: profile.email || '',
        avatar_url: profile.avatar_url || null,
        role: m.role,
      };
    });
    setMembers(formattedMembers);

    // Fetch expenses (don't join profiles — FK points to auth.users)
    const { data: expenseData } = await supabase
      .from('expenses')
      .select('*, expense_splits(user_id, amount_owed)')
      .eq('group_id', id)
      .order('created_at', { ascending: false });

    // Attach payer profile info from profilesMap
    const expensesWithProfiles = (expenseData || []).map((e: any) => ({
      ...e,
      profiles: profilesMap[e.paid_by] || { name: 'Unknown', avatar_url: null },
    }));
    setExpenses(expensesWithProfiles);

    // Fetch settlements
    const { data: settlements } = await supabase
      .from('settlements')
      .select('*')
      .eq('group_id', id);

    // Calculate balances
    const formattedExpenses = (expenseData || []).map((e: any) => ({
      id: e.id,
      paid_by: e.paid_by,
      total_amount: e.total_amount,
      splits: (e.expense_splits || []).map((s: any) => ({
        user_id: s.user_id,
        amount_owed: s.amount_owed,
      })),
    }));

    const formattedSettlements = (settlements || []).map((s: any) => ({
      id: s.id,
      from_user: s.from_user,
      to_user: s.to_user,
      amount: s.amount,
    }));

    const balances = calculateBalances(formattedExpenses, formattedSettlements);
    const simplifiedDebts = simplifyDebts(balances);
    setDebts(simplifiedDebts);
    setUserBalance(getUserBalance(user.id, simplifiedDebts));
    setLoading(false);
  }, [user, id, supabase]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAddExpense = async (data: {
    description: string;
    totalAmount: number;
    splitType: 'equal' | 'exact' | 'percentage';
    splits: { userId: string; amountOwed: number }[];
  }) => {
    await createExpense({
      groupId: id,
      ...data,
    });
    await fetchData();
  };

  const handleSettle = async (toUserId: string, amount: number) => {
    await settleDebt({
      groupId: id,
      toUserId,
      amount,
    });
    setShowSettleSheet(false);
    await fetchData();
  };

  const copyInviteCode = () => {
    if (group?.invite_code) {
      navigator.clipboard.writeText(group.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  if (authLoading) return <LoadingSpinner />;
  if (!group) return <div className="p-4 text-center" style={{ color: 'var(--muted)' }}>Group not found</div>;

  return (
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/groups">
            <motion.button
              whileTap={{ scale: 0.9 }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <ArrowLeft size={18} style={{ color: 'var(--text)' }} />
            </motion.button>
          </Link>
          <div>
            <h1 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
              {group.name}
            </h1>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              {members.length} member{members.length !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <Link href={`/groups/${id}/settings`}>
          <motion.button
            whileTap={{ scale: 0.9 }}
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <Settings size={18} style={{ color: 'var(--text)' }} />
          </motion.button>
        </Link>
      </div>

      {/* Balance */}
      <BalanceSummary owed={userBalance.owed} owing={userBalance.owing} />

      {/* Invite Code */}
      <motion.button
        whileTap={{ scale: 0.98 }}
        onClick={copyInviteCode}
        className="w-full flex items-center justify-between p-3 rounded-xl"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            Invite Code:
          </span>
          <span className="text-sm font-mono font-bold" style={{ color: 'var(--color-primary)' }}>
            {group.invite_code}
          </span>
        </div>
        {copiedCode ? (
          <Check size={16} style={{ color: 'var(--color-success)' }} />
        ) : (
          <Copy size={16} style={{ color: 'var(--muted)' }} />
        )}
      </motion.button>

      {/* Members */}
      <div className="flex -space-x-2">
        {members.map((member) => (
          <Avatar
            key={member.id}
            name={member.name}
            src={member.avatar_url}
            size="sm"
            className="ring-2 ring-[var(--bg)]"
          />
        ))}
      </div>

      {/* Tab Toggle */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab('expenses')}
          className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all"
          style={{
            background: activeTab === 'expenses' ? 'var(--color-primary)' : 'var(--surface)',
            color: activeTab === 'expenses' ? 'white' : 'var(--muted)',
            border: `1px solid ${activeTab === 'expenses' ? 'transparent' : 'var(--border)'}`,
          }}
        >
          Expenses
        </button>
        <button
          onClick={() => setActiveTab('balances')}
          className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all"
          style={{
            background: activeTab === 'balances' ? 'var(--color-primary)' : 'var(--surface)',
            color: activeTab === 'balances' ? 'white' : 'var(--muted)',
            border: `1px solid ${activeTab === 'balances' ? 'transparent' : 'var(--border)'}`,
          }}
        >
          Who Owes Who
        </button>
      </div>

      {/* Content */}
      {activeTab === 'expenses' ? (
        <div className="space-y-2">
          {expenses.length === 0 ? (
            <Card>
              <p className="text-sm text-center py-4" style={{ color: 'var(--muted)' }}>
                No expenses yet. Add one!
              </p>
            </Card>
          ) : (
            expenses.map((expense: any) => {
              const yourSplit = expense.expense_splits?.find(
                (s: any) => s.user_id === user?.id
              );
              return (
                <ExpenseCard
                  key={expense.id}
                  description={expense.description}
                  amount={expense.total_amount}
                  paidByName={expense.profiles?.name || 'Unknown'}
                  paidByAvatar={expense.profiles?.avatar_url}
                  date={expense.created_at}
                  splitType={expense.split_type}
                  yourShare={yourSplit?.amount_owed || 0}
                  isYouPayer={expense.paid_by === user?.id}
                />
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {debts.length === 0 ? (
            <Card>
              <p className="text-sm text-center py-4" style={{ color: 'var(--muted)' }}>
                All settled up! 🎉
              </p>
            </Card>
          ) : (
            debts.map((debt, index) => {
              const fromMember = members.find((m) => m.id === debt.from);
              const toMember = members.find((m) => m.id === debt.to);
              const isYouDebtor = debt.from === user?.id;

              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.08 }}
                >
                  <Card>
                    <div className="flex items-center gap-3">
                      <Avatar
                        name={fromMember?.name || '?'}
                        src={fromMember?.avatar_url}
                        size="sm"
                      />
                      <div className="flex-1">
                        <p className="text-sm" style={{ color: 'var(--text)' }}>
                          <span className="font-semibold">
                            {isYouDebtor ? 'You' : fromMember?.name}
                          </span>
                          {' '}owes{' '}
                          <span className="font-semibold">
                            {debt.to === user?.id ? 'you' : toMember?.name}
                          </span>
                        </p>
                        <p className="text-lg font-bold" style={{ color: 'var(--color-danger)' }}>
                          {formatCurrency(debt.amount)}
                        </p>
                      </div>
                      {isYouDebtor && (
                        <Button
                          size="sm"
                          onClick={() => handleSettle(debt.to, debt.amount)}
                        >
                          Settle
                        </Button>
                      )}
                    </div>
                  </Card>
                </motion.div>
              );
            })
          )}
        </div>
      )}

      {/* Floating Add Button */}
      <motion.button
        whileTap={{ scale: 0.9 }}
        whileHover={{ scale: 1.05 }}
        onClick={() => setShowAddExpense(true)}
        className="fixed bottom-24 right-4 max-w-md w-14 h-14 rounded-full flex items-center justify-center shadow-lg z-40"
        style={{
          background: 'linear-gradient(135deg, var(--color-primary), var(--color-secondary))',
        }}
      >
        <Plus size={24} className="text-white" />
      </motion.button>

      {/* Add Expense Sheet */}
      <AddExpenseSheet
        isOpen={showAddExpense}
        onClose={() => setShowAddExpense(false)}
        members={members}
        onSubmit={handleAddExpense}
      />
    </div>
  );
}
