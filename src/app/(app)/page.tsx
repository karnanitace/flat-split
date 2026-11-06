'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import BalanceSummary from '@/components/dashboard/BalanceSummary';
import ExpenseCard from '@/components/expenses/ExpenseCard';
import PendingPayments, { paymentsFor, type PaymentRecord } from '@/components/expenses/PendingPayments';
import ExpenseDetailSheet, { type ExpenseDetail, type Person } from '@/components/expenses/ExpenseDetailSheet';
import GroupRow from '@/components/groups/GroupRow';
import EmptyState from '@/components/ui/EmptyState';
import Wordmark from '@/components/ui/Wordmark';
import { buttonClass } from '@/components/ui/Button';
import { LedgerSkeleton, PageSkeleton } from '@/components/ui/Skeleton';
import { calculateBalances, simplifyDebts, getUserBalance } from '@/lib/balances';
import Link from 'next/link';

interface GroupData {
  id: string;
  name: string;
  balance: { owed: number; owing: number };
  memberCount: number;
}

export default function DashboardPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const [groups, setGroups] = useState<GroupData[]>([]);
  const [recentExpenses, setRecentExpenses] = useState<any[]>([]);
  const [totalOwed, setTotalOwed] = useState(0);
  const [totalOwing, setTotalOwing] = useState(0);
  const [loading, setLoading] = useState(true);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [selectedExpense, setSelectedExpense] = useState<ExpenseDetail | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!user) {
      if (!authLoading) setLoading(false);
      return;
    }

    const fetchData = async () => {
      // Fetch user's groups
      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id, groups(id, name)')
        .eq('user_id', user.id);

      if (!memberships || memberships.length === 0) {
        setLoading(false);
        return;
      }

      const groupIds = memberships.map((m: any) => m.group_id);

      // Fetch ALL data in parallel (instead of sequential per-group queries)
      const [membersRes, expensesRes, settlementsRes, recentRes, profilesRes] = await Promise.all([
        supabase
          .from('group_members')
          .select('group_id, user_id')
          .in('group_id', groupIds),
        supabase
          .from('expenses')
          .select('id, group_id, paid_by, total_amount, expense_splits(user_id, amount_owed)')
          .in('group_id', groupIds),
        supabase
          .from('settlements')
          .select('*')
          .in('group_id', groupIds),
        supabase
          .from('expenses')
          .select('*, expense_splits(user_id, amount_owed)')
          .in('group_id', groupIds)
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('profiles')
          .select('id, name, avatar_url'),
      ]);

      const allMembers = membersRes.data || [];
      const allExpenses = expensesRes.data || [];
      const settlementRows = settlementsRes.data || [];
      const allSettlements = settlementRows.filter((s: any) => s.status === 'confirmed');

      // Build profiles lookup
      const profilesMap = (profilesRes.data || []).reduce((acc: any, p: any) => {
        acc[p.id] = p;
        return acc;
      }, {} as Record<string, any>);

      setPeople(profilesMap);

      const groupNames = Object.fromEntries(
        memberships.map((m: any) => [m.group_id, m.groups?.name])
      );
      setPayments(
        paymentsFor(settlementRows as (PaymentRecord & { group_id: string })[], user.id).map((p) => ({
          ...p,
          groupName: groupNames[p.group_id],
        }))
      );

      let overallOwed = 0;
      let overallOwing = 0;
      const groupDataList: GroupData[] = [];

      for (const membership of memberships) {
        const group = (membership as any).groups;
        if (!group) continue;

        const memberCount = allMembers.filter((m: any) => m.group_id === group.id).length;

        const groupExpenses = allExpenses
          .filter((e: any) => e.group_id === group.id)
          .map((e: any) => ({
            id: e.id,
            paid_by: e.paid_by,
            total_amount: e.total_amount,
            splits: (e.expense_splits || []).map((s: any) => ({
              user_id: s.user_id,
              amount_owed: s.amount_owed,
            })),
          }));

        const groupSettlements = allSettlements
          .filter((s: any) => s.group_id === group.id)
          .map((s: any) => ({
            id: s.id,
            from_user: s.from_user,
            to_user: s.to_user,
            amount: s.amount,
          }));

        const balances = calculateBalances(groupExpenses, groupSettlements);
        const debts = simplifyDebts(balances);
        const userBalance = getUserBalance(user.id, debts);

        overallOwed += userBalance.owed;
        overallOwing += userBalance.owing;

        groupDataList.push({
          id: group.id,
          name: group.name,
          balance: userBalance,
          memberCount,
        });
      }

      setGroups(groupDataList);
      setTotalOwed(overallOwed);
      setTotalOwing(overallOwing);

      // Attach profiles to recent expenses
      const recentWithProfiles = (recentRes.data || []).map((e: any) => ({
        ...e,
        profiles: profilesMap[e.paid_by] || { name: 'Unknown', avatar_url: null },
      }));
      setRecentExpenses(recentWithProfiles);
      setLoading(false);
    };

    fetchData();
  }, [user, authLoading, supabase, reloadKey]);

  if (authLoading) {
    return <PageSkeleton />;
  }

  return (
    <div className="page">
      <header className="stack stack--tight">
        <Wordmark className="lg:hidden" />
        <h1 className="text-xl">Welcome back, {(profile?.name || 'Friend').split(' ')[0]}</h1>
      </header>

      <BalanceSummary owed={totalOwed} owing={totalOwing} />

      <PendingPayments
        payments={payments}
        people={people}
        currentUserId={user?.id}
        onChanged={() => setReloadKey((key) => key + 1)}
      />

      <div className="columns">
        <section className="stack stack--tight" aria-labelledby="home-groups">
          <div className="section-head">
            <h2 id="home-groups">Your groups</h2>
            <Link href="/groups" className="link">
              See all
            </Link>
          </div>

          {loading ? (
            <LedgerSkeleton rows={3} />
          ) : groups.length === 0 ? (
            <EmptyState
              title="No groups yet"
              body="Create one to start splitting!"
              action={
                <Link href="/groups/new" className={buttonClass()}>
                  Create group
                </Link>
              }
            />
          ) : (
            <ul className="ledger">
              {groups.map((group) => (
                <GroupRow
                  key={group.id}
                  id={group.id}
                  name={group.name}
                  memberCount={group.memberCount}
                  owed={group.balance.owed}
                  owing={group.balance.owing}
                />
              ))}
            </ul>
          )}
        </section>

        <section className="stack stack--tight" aria-labelledby="home-activity">
          <div className="section-head">
            <h2 id="home-activity">Recent activity</h2>
            <Link href="/activity" className="link">
              All activity
            </Link>
          </div>

          {loading ? (
            <LedgerSkeleton rows={5} />
          ) : recentExpenses.length === 0 ? (
            <EmptyState title="No expenses yet" body="Expenses added to your groups appear here." />
          ) : (
            <ul className="ledger">
              {recentExpenses.map((expense: any) => {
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
          )}
        </section>
      </div>

      <ExpenseDetailSheet
        expense={selectedExpense}
        people={people}
        currentUserId={user?.id}
        onClose={() => setSelectedExpense(null)}
      />
    </div>
  );
}
