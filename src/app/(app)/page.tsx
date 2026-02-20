'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import BalanceSummary from '@/components/dashboard/BalanceSummary';
import ExpenseCard from '@/components/expenses/ExpenseCard';
import Card from '@/components/ui/Card';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { calculateBalances, simplifyDebts, getUserBalance } from '@/lib/balances';
import { TrendingUp, ArrowRight } from 'lucide-react';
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
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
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
      const allSettlements = settlementsRes.data || [];

      // Build profiles lookup
      const profilesMap = (profilesRes.data || []).reduce((acc: any, p: any) => {
        acc[p.id] = p;
        return acc;
      }, {} as Record<string, any>);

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
  }, [user, supabase]);

  if (authLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
          Welcome back
        </p>
        <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
          {profile?.name || 'Friend'} 👋
        </h1>
      </motion.div>

      {/* Balance Summary */}
      <BalanceSummary owed={totalOwed} owing={totalOwing} />

      {/* Groups */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            Your Groups
          </h2>
          <Link
            href="/groups"
            className="text-xs font-medium flex items-center gap-1"
            style={{ color: 'var(--color-primary)' }}
          >
            See all <ArrowRight size={12} />
          </Link>
        </div>

        {groups.length === 0 ? (
          <Card>
            <div className="text-center py-4">
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                No groups yet. Create one to start splitting!
              </p>
              <Link
                href="/groups/new"
                className="text-sm font-semibold mt-2 inline-block"
                style={{ color: 'var(--color-primary)' }}
              >
                + Create Group
              </Link>
            </div>
          </Card>
        ) : (
          <div className="space-y-2">
            {groups.map((group, i) => (
              <Link key={group.id} href={`/groups/${group.id}`}>
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                >
                  <Card onClick={() => {}}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                          {group.name}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {group.memberCount} members
                        </p>
                      </div>
                      <div className="text-right">
                        {group.balance.owed > 0 && (
                          <p className="text-xs font-semibold" style={{ color: 'var(--color-success)' }}>
                            +€{group.balance.owed.toFixed(2)}
                          </p>
                        )}
                        {group.balance.owing > 0 && (
                          <p className="text-xs font-semibold" style={{ color: 'var(--color-danger)' }}>
                            -€{group.balance.owing.toFixed(2)}
                          </p>
                        )}
                        {group.balance.owed === 0 && group.balance.owing === 0 && (
                          <p className="text-xs" style={{ color: 'var(--muted)' }}>Settled ✓</p>
                        )}
                      </div>
                    </div>
                  </Card>
                </motion.div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent Activity */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
            <TrendingUp size={14} /> Recent Activity
          </h2>
        </div>

        {recentExpenses.length === 0 ? (
          <Card>
            <p className="text-sm text-center py-3" style={{ color: 'var(--muted)' }}>
              No expenses yet
            </p>
          </Card>
        ) : (
          <div className="space-y-2">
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
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
