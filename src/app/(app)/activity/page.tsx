'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import ExpenseCard from '@/components/expenses/ExpenseCard';
import Card from '@/components/ui/Card';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Avatar from '@/components/ui/Avatar';
import { formatCurrency } from '@/lib/balances';
import { Activity as ActivityIcon, ArrowDownLeft, ArrowUpRight } from 'lucide-react';

export default function ActivityPage() {
  const { user, loading: authLoading } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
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
  }, [user, supabase]);

  if (authLoading) return <LoadingSpinner />;

  return (
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
      <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text)' }}>
        <ActivityIcon size={22} style={{ color: 'var(--color-primary)' }} />
        Activity
      </h1>

      {activities.length === 0 ? (
        <div className="text-center py-12">
          <div
            className="w-16 h-16 rounded-full mx-auto mb-3 flex items-center justify-center"
            style={{ background: 'rgba(108,92,231,0.1)' }}
          >
            <ActivityIcon size={28} style={{ color: 'var(--color-primary)' }} />
          </div>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            No activity yet
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {activities.map((activity: any, index: number) => {
            if (activity.type === 'expense') {
              const yourSplit = activity.expense_splits?.find(
                (s: any) => s.user_id === user?.id
              );
              return (
                <div key={`expense-${activity.id}`}>
                  {/* Group label */}
                  <p className="text-[10px] font-medium mb-1 pl-1" style={{ color: 'var(--muted)' }}>
                    {activity.groups?.name}
                  </p>
                  <ExpenseCard
                    description={activity.description}
                    amount={activity.total_amount}
                    paidByName={activity.profiles?.name || 'Unknown'}
                    paidByAvatar={activity.profiles?.avatar_url}
                    date={activity.created_at}
                    splitType={activity.split_type}
                    yourShare={yourSplit?.amount_owed || 0}
                    isYouPayer={activity.paid_by === user?.id}
                  />
                </div>
              );
            }

            // Settlement
            const isSender = activity.from_user === user?.id;
            return (
              <motion.div
                key={`settlement-${activity.id}`}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <p className="text-[10px] font-medium mb-1 pl-1" style={{ color: 'var(--muted)' }}>
                  {activity.groups?.name}
                </p>
                <Card padding="sm">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ background: 'rgba(0,184,148,0.1)' }}
                    >
                      {isSender ? (
                        <ArrowUpRight size={18} style={{ color: 'var(--color-success)' }} />
                      ) : (
                        <ArrowDownLeft size={18} style={{ color: 'var(--color-success)' }} />
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>
                        {isSender ? 'You paid' : `${activity.from_profile?.name} paid you`}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--muted)' }}>
                        {!isSender
                          ? ''
                          : `to ${activity.to_profile?.name}`}
                        {' · '}
                        {new Date(activity.settled_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                    <p className="text-sm font-bold" style={{ color: 'var(--color-success)' }}>
                      {formatCurrency(activity.amount)}
                    </p>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
