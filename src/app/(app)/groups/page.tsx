'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { buttonClass } from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import GroupRow from '@/components/groups/GroupRow';
import PageHeader from '@/components/layout/PageHeader';
import { LedgerSkeleton, PageSkeleton } from '@/components/ui/Skeleton';
import { calculateBalances, simplifyDebts, getUserBalance, type Settlement } from '@/lib/balances';
import { formatShortDate } from '@/lib/dates';
import { Plus } from 'lucide-react';

interface GroupExpense {
  id: string;
  group_id: string;
  paid_by: string;
  total_amount: number;
  description: string;
  created_at: string;
  expense_splits: { user_id: string; amount_owed: number }[] | null;
}

export default function GroupsPage() {
  const { user, loading: authLoading } = useAuth();
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!user) {
      if (!authLoading) setLoading(false);
      return;
    }

    const fetchGroups = async () => {
      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id, groups(id, name, description, created_at)')
        .eq('user_id', user.id);

      if (memberships && memberships.length > 0) {
        const groupIds = memberships.map((m: any) => m.group_id);

        // Single batch query for all member counts
        const { data: allMembers } = await supabase
          .from('group_members')
          .select('group_id')
          .in('group_id', groupIds);

        const [expensesRes, settlementsRes] = await Promise.all([
          supabase
            .from('expenses')
            .select('id, group_id, paid_by, total_amount, description, created_at, expense_splits(user_id, amount_owed)')
            .in('group_id', groupIds)
            .order('created_at', { ascending: false }),
          supabase
            .from('settlements')
            .select('*')
            .eq('status', 'confirmed')
            .in('group_id', groupIds),
        ]);

        const allExpenses = (expensesRes.data || []) as unknown as GroupExpense[];
        const allSettlements = (settlementsRes.data || []) as (Settlement & { group_id: string })[];

        const groupsWithCounts = memberships.map((m: any) => {
          const groupExpenses = allExpenses.filter((e) => e.group_id === m.group_id);
          const balances = calculateBalances(
            groupExpenses.map((e) => ({
              id: e.id,
              paid_by: e.paid_by,
              total_amount: e.total_amount,
              splits: e.expense_splits || [],
            })),
            allSettlements.filter((s) => s.group_id === m.group_id)
          );
          const latest = groupExpenses[0];

          return {
            ...m.groups,
            memberCount: (allMembers || []).filter((member: any) => member.group_id === m.group_id).length,
            balance: getUserBalance(user.id, simplifyDebts(balances)),
            lastActivity: latest ? `${latest.description}, ${formatShortDate(latest.created_at)}` : null,
          };
        });
        setGroups(groupsWithCounts);
      }
      setLoading(false);
    };

    fetchGroups();
  }, [user, authLoading, supabase]);

  if (authLoading) return <PageSkeleton />;

  return (
    <div className="page">
      <PageHeader
        title="Groups"
        actions={
          <Link href="/groups/new" className={buttonClass('primary', 'sm')}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            New
          </Link>
        }
      />

      {loading ? (
        <LedgerSkeleton />
      ) : groups.length === 0 ? (
        <EmptyState
          title="No groups yet"
          body="Create a group to start splitting expenses with friends."
          action={
            <Link href="/groups/new" className={buttonClass()}>
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              Create your first group
            </Link>
          }
        />
      ) : (
        <div>
          <div className="ledger-head" aria-hidden="true">
            <span>Group</span>
            <span>Members</span>
            <span>Last activity</span>
            <span>Your balance</span>
          </div>
          <ul className="ledger">
            {groups.map((group) => (
              <GroupRow
                key={group.id}
                id={group.id}
                name={group.name}
                memberCount={group.memberCount}
                owed={group.balance.owed}
                owing={group.balance.owing}
                lastActivity={group.lastActivity}
                wide
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
