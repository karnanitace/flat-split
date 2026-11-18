'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { createExpense, deleteExpense, settleDebt, updateExpense } from '@/app/actions/expenses';
import { calculateBalances, simplifyDebts, getUserBalance } from '@/lib/balances';
import BalanceSummary from '@/components/dashboard/BalanceSummary';
import ExpenseCard from '@/components/expenses/ExpenseCard';
import AddExpenseSheet, { type ExpenseFormData } from '@/components/expenses/AddExpenseSheet';
import ExpenseDetailSheet, { type ExpenseDetail } from '@/components/expenses/ExpenseDetailSheet';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import Money from '@/components/ui/Money';
import Notice from '@/components/ui/Notice';
import Segmented from '@/components/ui/Segmented';
import { PageSkeleton } from '@/components/ui/Skeleton';
import PendingPayments, { paymentsFor, type PaymentRecord } from '@/components/expenses/PendingPayments';
import SettleSheet from '@/components/expenses/SettleSheet';
import { Plus, Settings, Copy, Check } from 'lucide-react';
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
  // Kept after the sheet closes so its exit animation still shows the expense
  const [editingExpense, setEditingExpense] = useState<ExpenseDetail | null>(null);
  const [showSettleSheet, setShowSettleSheet] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeTab, setActiveTab] = useState<'expenses' | 'balances'>('expenses');
  const [selectedExpense, setSelectedExpense] = useState<ExpenseDetail | null>(null);
  const [settleTarget, setSettleTarget] = useState<{ to: string; amount: number } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const fetchData = useCallback(async () => {
    if (!user) {
      if (!authLoading) setLoading(false);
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

    setPayments(paymentsFor((settlements || []) as PaymentRecord[], user.id));

    // Only payments the recipient confirmed change what anyone owes
    const confirmedSettlements = (settlements || []).filter((s: any) => s.status === 'confirmed');
    const formattedSettlements = confirmedSettlements.map((s: any) => ({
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
  }, [user, authLoading, id, supabase]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveExpense = async (data: ExpenseFormData) => {
    const result = editingExpense
      ? await updateExpense({
          expenseId: editingExpense.id,
          groupId: id,
          ...data,
          paidBy: data.paidBy || editingExpense.paid_by,
        })
      : await createExpense({ groupId: id, ...data });
    if (result.error) return result.error;
    await fetchData();
    return null;
  };

  const openAddExpense = () => {
    setEditingExpense(null);
    setShowAddExpense(true);
  };

  const openEditExpense = (expense: ExpenseDetail) => {
    setSelectedExpense(null);
    setEditingExpense(expense);
    setShowAddExpense(true);
  };

  const handleDeleteExpense = async (expense: ExpenseDetail) => {
    const result = await deleteExpense(expense.id, id);
    if (result.error) return result.error;
    setSelectedExpense(null);
    await fetchData();
    return null;
  };

  const handleSettle = async (toUserId: string, amount: number) => {
    const result = await settleDebt({
      groupId: id,
      toUserId,
      amount,
    });
    setShowSettleSheet(false);
    setActionError(result.error);
    await fetchData();
  };

  const copyInviteCode = () => {
    if (group?.invite_code) {
      navigator.clipboard.writeText(group.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  if (authLoading || loading) return <PageSkeleton />;
  if (!group) {
    return (
      <div className="page page--narrow">
        <EmptyState title="Group not found" body="It may have been removed, or you may no longer be a member." />
      </div>
    );
  }

  const people = Object.fromEntries(members.map((m) => [m.id, m]));
  const settleName = settleTarget ? people[settleTarget.to]?.name || 'Unknown' : '';

  return (
    <div className="page">
      <PageHeader
        title={group.name}
        subtitle={`${members.length} member${members.length !== 1 ? 's' : ''}`}
        backHref="/groups"
        backLabel="Back to groups"
        actions={
          <Link href={`/groups/${id}/settings`} className="icon-btn" aria-label="Group settings">
            <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        }
      />

      {actionError && <Notice>{actionError}</Notice>}

      <div className="columns">
        <div className="stack columns__sticky">
          <BalanceSummary owed={userBalance.owed} owing={userBalance.owing} label="Your balance" />

          <Button fullWidth onClick={openAddExpense}>
            <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
            Add expense
          </Button>

          <div className="flex items-center justify-between gap-3">
            <div className="flex -space-x-1">
              {members.map((member) => (
                <Avatar
                  key={member.id}
                  name={member.name}
                  src={member.avatar_url}
                  size="sm"
                  className="ring-2 ring-paper"
                />
              ))}
            </div>
            <button type="button" onClick={copyInviteCode} className="btn btn--ghost btn--sm min-w-0">
              {copiedCode ? (
                <Check size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
              {copiedCode ? 'Copied' : `Invite code ${group.invite_code}`}
            </button>
          </div>
        </div>

        <div className="stack stack--tight">
          <PendingPayments
            payments={payments}
            people={people}
            currentUserId={user?.id}
            onChanged={fetchData}
          />

          <Segmented
            label="Group view"
            options={[
              { value: 'expenses', label: 'Expenses' },
              { value: 'balances', label: 'Who owes who' },
            ]}
            value={activeTab}
            onChange={setActiveTab}
          />

          {activeTab === 'expenses' ? (
            expenses.length === 0 ? (
              <EmptyState title="No expenses yet" body="Add the first one and FlatSplit works out who owes who." />
            ) : (
              <ul className="ledger">
                {expenses.map((expense: any) => {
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
                      onClick={() => setSelectedExpense(expense)}
                    />
                  );
                })}
              </ul>
            )
          ) : debts.length === 0 ? (
            <EmptyState title="All settled up" body="Nobody in this group owes anything right now." />
          ) : (
            <ul className="ledger">
              {debts.map((debt, index) => {
                const fromMember = members.find((m) => m.id === debt.from);
                const toMember = members.find((m) => m.id === debt.to);
                const isYouDebtor = debt.from === user?.id;
                const isYouCreditor = debt.to === user?.id;
                const isWaiting = payments.some(
                  (p) => p.status === 'pending' && p.from_user === debt.from && p.to_user === debt.to
                );

                return (
                  <li key={index} className="ledger__item">
                    <div className="ledger__row">
                      <Avatar name={fromMember?.name || '?'} src={fromMember?.avatar_url} size="md" />
                      <span className="ledger__main">
                        <span className="ledger__title">
                          {isYouDebtor ? 'You' : fromMember?.name} {isYouDebtor ? 'owe' : 'owes'}{' '}
                          {isYouCreditor ? 'you' : toMember?.name}
                        </span>
                        <Money
                          amount={debt.amount}
                          tone={isYouDebtor ? 'negative' : isYouCreditor ? 'positive' : undefined}
                        />
                      </span>
                      {isYouDebtor && isWaiting && <span className="ledger__note">Waiting</span>}
                      {isYouDebtor && !isWaiting && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setSettleTarget(debt);
                            setShowSettleSheet(true);
                          }}
                        >
                          Settle
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <AddExpenseSheet
        key={editingExpense?.id ?? 'new'}
        isOpen={showAddExpense}
        onClose={() => setShowAddExpense(false)}
        members={members}
        currentUserId={user?.id}
        expense={editingExpense}
        onSubmit={handleSaveExpense}
      />

      <ExpenseDetailSheet
        expense={selectedExpense}
        people={people}
        currentUserId={user?.id}
        onClose={() => setSelectedExpense(null)}
        onEdit={openEditExpense}
        onDelete={handleDeleteExpense}
      />

      <SettleSheet
        isOpen={showSettleSheet}
        onClose={() => setShowSettleSheet(false)}
        target={settleTarget}
        recipientName={settleName}
        groupName={group.name}
        onRecord={handleSettle}
      />
    </div>
  );
}
