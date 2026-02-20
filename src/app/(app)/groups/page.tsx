'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Avatar from '@/components/ui/Avatar';
import { Plus, Users, ChevronRight } from 'lucide-react';

export default function GroupsPage() {
  const { user, loading: authLoading } = useAuth();
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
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

        const groupsWithCounts = memberships.map((m: any) => ({
          ...m.groups,
          memberCount: (allMembers || []).filter((member: any) => member.group_id === m.group_id).length,
        }));
        setGroups(groupsWithCounts);
      }
      setLoading(false);
    };

    fetchGroups();
  }, [user, supabase]);

  if (authLoading) return <LoadingSpinner />;

  return (
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
          Groups
        </h1>
        <Link href="/groups/new">
          <Button size="sm">
            <Plus size={16} />
            New
          </Button>
        </Link>
      </div>

      {/* Groups List */}
      {groups.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-12"
        >
          <div
            className="w-20 h-20 rounded-full mx-auto mb-4 flex items-center justify-center"
            style={{ background: 'rgba(108,92,231,0.1)' }}
          >
            <Users size={32} style={{ color: 'var(--color-primary)' }} />
          </div>
          <h2 className="text-lg font-bold mb-1" style={{ color: 'var(--text)' }}>
            No groups yet
          </h2>
          <p className="text-sm mb-4" style={{ color: 'var(--muted)' }}>
            Create a group to start splitting expenses with friends
          </p>
          <Link href="/groups/new">
            <Button>
              <Plus size={16} />
              Create Your First Group
            </Button>
          </Link>
        </motion.div>
      ) : (
        <div className="space-y-3">
          {groups.map((group, index) => (
            <Link key={group.id} href={`/groups/${group.id}`}>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08 }}
              >
                <Card onClick={() => {}} padding="md">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-lg"
                      style={{
                        background: `linear-gradient(135deg, ${
                          ['var(--color-primary)', 'var(--color-secondary)', 'var(--color-accent)'][
                            index % 3
                          ]
                        }, ${
                          ['var(--color-primary-dark)', 'var(--color-success)', 'var(--color-warning)'][
                            index % 3
                          ]
                        })`,
                      }}
                    >
                      {group.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate" style={{ color: 'var(--text)' }}>
                        {group.name}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--muted)' }}>
                        {group.memberCount} member{group.memberCount !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <ChevronRight size={18} style={{ color: 'var(--muted)' }} />
                  </div>
                </Card>
              </motion.div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
