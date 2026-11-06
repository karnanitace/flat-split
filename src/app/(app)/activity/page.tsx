'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import ExpenseCard from '@/components/expenses/ExpenseCard';
import ExpenseDetailSheet, { type ExpenseDetail, type Person } from '@/components/expenses/ExpenseDetailSheet';
import PageHeader from '@/components/layout/PageHeader';
import EmptyState from '@/components/ui/EmptyState';
import Money from '@/components/ui/Money';
import { LedgerSkeleton, PageSkeleton } from '@/components/ui/Skeleton';
import { groupByDay } from '@/lib/dates';
import { ArrowLeftRight } from 'lucide-react';

export default function ActivityPage() {
  const { user, loading: authLoading } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [selectedExpense, setSelectedExpense] = useState<ExpenseDetail | null>(null);

  useEffect(() => {
    if (!user) {
      if (!authLoading) setLoading(false);
      return;
    }

    const fetchActivity = async () => {
      // Get user's group IDs
      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id);

      const groupIds = (memberships || []).map((m: any) => m.group_id);

      if (groupIds.length === 0) {
        setLoading(false);
        return;
      }

      // Fetch expenses, settlements, profiles and groups in parallel
      const [expensesRes, settlementsRes, profilesRes, groupsRes] = await Promise.all([
        supabase
          .from('expenses')
          .select('*, expense_splits(user_id, amount_owed)')
          .in('group_id', groupIds)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('settlements')
          .select('*')
          .eq('status', 'confirmed')
          .in('group_id', groupIds)
          .order('settled_at', { ascending: false })
          .limit(20),
        supabase
          .from('profiles')
          .select('id, name, avatar_url'),
        supabase
          .from('groups')
          .select('id, name')
          .in('id', groupIds),
      ]);

      // Build lookup maps
      const profilesMap = (profilesRes.data || []).reduce((acc: any, p: any) => {
        acc[p.id] = p;
        return acc;
      }, {} as Record<string, any>);

      setPeople(profilesMap);

      const groupsMap = (groupsRes.data || []).reduce((acc: any, g: any) => {
        acc[g.id] = g;
        return acc;
      }, {} as Record<string, any>);

      // Attach profiles and groups
      const expenses = (expensesRes.data || []).map((e: any) => ({
        ...e,
        profiles: profilesMap[e.paid_by] || { name: 'Unknown', avatar_url: null },
        groups: groupsMap[e.group_id] || { name: 'Unknown' },
      }));

      const settlements = (settlementsRes.data || []).map((s: any) => ({
        ...s,
        from_profile: profilesMap[s.from_user] || { name: 'Unknown', avatar_url: null },
        to_profile: profilesMap[s.to_user] || { name: 'Unknown', avatar_url: null },
        groups: groupsMap[s.group_id] || { name: 'Unknown' },
      }));

      // Merge and sort
      const allActivities = [
        ...expenses.map((e: any) => ({ ...e, type: 'expense', timestamp: e.created_at })),
        ...settlements.map((s: any) => ({ ...s, type: 'settlement', timestamp: s.settled_at })),
      ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      setActivities(allActivities);
      setLoading(false);
    };

    fetchActivity();
  }, [user, authLoading, supabase]);

  if (authLoading) return <PageSkeleton />;

  const days = groupByDay(activities, (activity) => activity.timestamp);

  return (
    <div className="page page--narrow lg:max-w-[60rem]">
      <PageHeader title="Activity" />

      {loading ? (
        <LedgerSkeleton rows={6} />
      ) : activities.length === 0 ? (
        <EmptyState title="No activity yet" body="Expenses and settlements from your groups appear here." />
      ) : (
        <div className="stack">
          {days.map((day) => (
            <section key={day.heading} className="day" aria-label={day.heading}>
              <h2 className="day__label">{day.heading}</h2>
              <ul className="ledger">
                {day.items.map((activity: any) => {
                  if (activity.type === 'expense') {
                    const yourSplit = activity.expense_splits?.find(
                      (s: any) => s.user_id === user?.id
                    );
                    return (
                      <ExpenseCard
                        key={`expense-${activity.id}`}
                        description={activity.description}
                        amount={activity.total_amount}
                        paidByName={activity.profiles?.name || 'Unknown'}
                        paidByAvatar={activity.profiles?.avatar_url}
                        date={activity.created_at}
                        splitType={activity.split_type}
                        yourShare={yourSplit?.amount_owed || 0}
                        isYouPayer={activity.paid_by === user?.id}
                        groupName={activity.groups?.name}
                        hideDate
                        onClick={() => setSelectedExpense(activity)}
                      />
                    );
                  }

                  // Settlement
                  const isSender = activity.from_user === user?.id;
                  const isReceiver = activity.to_user === user?.id;
                  return (
                    <li key={`settlement-${activity.id}`} className="ledger__item">
                      <div className="ledger__row">
                        <span className="ledger__glyph">
                          <ArrowLeftRight size={16} strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <span className="ledger__main">
                          <span className="ledger__title">
                            {isSender
                              ? `You paid ${activity.to_profile?.name}`
                              : isReceiver
                                ? `${activity.from_profile?.name} paid you`
                                : `${activity.from_profile?.name} paid ${activity.to_profile?.name}`}
                          </span>
                          <span className="ledger__meta">{activity.groups?.name}</span>
                        </span>
                        <span className="ledger__side">
                          <Money amount={activity.amount} tone={isReceiver ? 'positive' : undefined} />
                          <span className="ledger__note">settled</span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ExpenseDetailSheet
        expense={selectedExpense}
        people={people}
        currentUserId={user?.id}
        onClose={() => setSelectedExpense(null)}
      />
    </div>
  );
}
