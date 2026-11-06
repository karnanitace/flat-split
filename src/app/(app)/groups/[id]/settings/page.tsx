'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { leaveGroup } from '@/app/actions/expenses';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import PageHeader from '@/components/layout/PageHeader';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { Copy, Check, LogOut, Share2 } from 'lucide-react';

export default function GroupSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [group, setGroup] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      const { data: groupData } = await supabase
        .from('groups')
        .select('*')
        .eq('id', id)
        .single();
      setGroup(groupData);

      const { data: memberData } = await supabase
        .from('group_members')
        .select('user_id, role, joined_at')
        .eq('group_id', id);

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

      setMembers(
        (memberData || []).map((m: any) => {
          const profile = profilesMap[m.user_id] || {};
          return {
            id: m.user_id,
            name: profile.name || 'Unknown',
            email: profile.email || '',
            avatar_url: profile.avatar_url || null,
            role: m.role,
            joined_at: m.joined_at,
          };
        })
      );
      setLoading(false);
    };
    fetchData();
  }, [id, supabase]);

  const copyInviteCode = () => {
    if (group?.invite_code) {
      navigator.clipboard.writeText(group.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const copyInviteLink = () => {
    const link = `${window.location.origin}/groups/join?code=${group?.invite_code}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleLeaveGroup = async () => {
    if (!confirm('Are you sure you want to leave this group?')) return;
    setLeaving(true);
    await leaveGroup(id);
    router.push('/groups');
  };

  if (loading) return <PageSkeleton />;
  if (!group) {
    return (
      <div className="page page--narrow">
        <EmptyState title="Group not found" body="It may have been removed, or you may no longer be a member." />
      </div>
    );
  }

  return (
    <div className="page page--narrow">
      <PageHeader
        title="Settings"
        subtitle={group.description ? `${group.name}: ${group.description}` : group.name}
        backHref={`/groups/${id}`}
        backLabel="Back to group"
      />

      <div>
        <section className="setting" aria-labelledby="settings-invite">
          <h2 id="settings-invite">Invite members</h2>
          <div className="setting__rows">
            <div className="setting__row">
              <div className="min-w-0">
                <p className="setting__term">Invite code</p>
                <p className="code">{group.invite_code}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={copyInviteCode}>
                {copiedCode ? (
                  <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
                {copiedCode ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <div className="setting__row">
              <p className="setting__term">Invite link</p>
              <Button size="sm" variant="secondary" onClick={copyInviteLink}>
                <Share2 size={16} strokeWidth={1.75} aria-hidden="true" />
                {copiedLink ? 'Link copied' : 'Copy invite link'}
              </Button>
            </div>
          </div>
        </section>

        <section className="setting" aria-labelledby="settings-members">
          <h2 id="settings-members">Members ({members.length})</h2>
          <ul className="ledger">
            {members.map((member) => (
              <li key={member.id} className="ledger__item">
                <div className="ledger__row">
                  <Avatar name={member.name} src={member.avatar_url} size="md" />
                  <span className="ledger__main">
                    <span className="ledger__title">
                      {member.name} {member.id === user?.id && '(You)'}
                    </span>
                    <span className="ledger__meta">{member.email}</span>
                  </span>
                  {member.role === 'admin' && <span className="tag">Admin</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="setting" aria-labelledby="settings-leave">
          <h2 id="settings-leave">Leave group</h2>
          <div>
            <Button variant="danger" onClick={handleLeaveGroup} loading={leaving}>
              <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
              Leave group
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
