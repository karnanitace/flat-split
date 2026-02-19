'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { leaveGroup } from '@/app/actions/expenses';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { ArrowLeft, Copy, Check, LogOut, Users, Share2 } from 'lucide-react';
import Link from 'next/link';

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

  if (loading) return <LoadingSpinner />;
  if (!group) return null;

  return (
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link href={`/groups/${id}`}>
          <motion.button
            whileTap={{ scale: 0.9 }}
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <ArrowLeft size={18} style={{ color: 'var(--text)' }} />
          </motion.button>
        </Link>
        <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
          Settings
        </h1>
      </div>

      {/* Group Info */}
      <Card>
        <div className="text-center">
          <div
            className="w-16 h-16 rounded-2xl mx-auto mb-3 flex items-center justify-center text-2xl"
            style={{ background: 'linear-gradient(135deg, var(--color-primary), var(--color-secondary))' }}
          >
            {group.name.charAt(0).toUpperCase()}
          </div>
          <h2 className="font-bold text-lg" style={{ color: 'var(--text)' }}>{group.name}</h2>
          {group.description && (
            <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{group.description}</p>
          )}
        </div>
      </Card>

      {/* Invite Section */}
      <Card>
        <h3 className="text-sm font-bold mb-3" style={{ color: 'var(--text)' }}>
          Invite Members
        </h3>
        <div className="space-y-2">
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={copyInviteCode}
            className="w-full flex items-center justify-between p-3 rounded-xl"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <div>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>Invite Code</p>
              <p className="text-sm font-mono font-bold" style={{ color: 'var(--color-primary)' }}>
                {group.invite_code}
              </p>
            </div>
            {copiedCode ? <Check size={16} style={{ color: 'var(--color-success)' }} /> : <Copy size={16} style={{ color: 'var(--muted)' }} />}
          </motion.button>

          <Button variant="secondary" fullWidth onClick={copyInviteLink}>
            <Share2 size={16} />
            {copiedLink ? 'Link Copied!' : 'Copy Invite Link'}
          </Button>
        </div>
      </Card>

      {/* Members List */}
      <Card>
        <h3 className="text-sm font-bold mb-3 flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
          <Users size={14} /> Members ({members.length})
        </h3>
        <div className="space-y-3">
          {members.map((member) => (
            <div key={member.id} className="flex items-center gap-3">
              <Avatar name={member.name} src={member.avatar_url} size="md" />
              <div className="flex-1">
                <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>
                  {member.name} {member.id === user?.id && '(You)'}
                </p>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {member.email}
                </p>
              </div>
              {member.role === 'admin' && (
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(108,92,231,0.1)', color: 'var(--color-primary)' }}
                >
                  Admin
                </span>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Leave Group */}
      <Button variant="danger" fullWidth onClick={handleLeaveGroup} loading={leaving}>
        <LogOut size={16} />
        Leave Group
      </Button>
    </div>
  );
}
