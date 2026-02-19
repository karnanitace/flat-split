'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { useRouter } from 'next/navigation';
import { createGroup, joinGroup } from '@/app/actions/expenses';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import { Users, Hash, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

const createSchema = Yup.object({
  name: Yup.string().min(2, 'Min 2 characters').required('Group name is required'),
  description: Yup.string(),
});

const joinSchema = Yup.object({
  inviteCode: Yup.string().required('Invite code is required'),
});

type Mode = 'create' | 'join';

export default function NewGroupPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('create');
  const [error, setError] = useState('');

  const createFormik = useFormik({
    initialValues: { name: '', description: '' },
    validationSchema: createSchema,
    onSubmit: async (values, { setSubmitting }) => {
      setError('');
      const result = await createGroup(values);
      if (result.error) {
        setError(result.error);
      } else {
        router.push(`/groups/${result.data?.id}`);
      }
      setSubmitting(false);
    },
  });

  const joinFormik = useFormik({
    initialValues: { inviteCode: '' },
    validationSchema: joinSchema,
    onSubmit: async (values, { setSubmitting }) => {
      setError('');
      const result = await joinGroup(values.inviteCode);
      if (result.error) {
        setError(result.error);
      } else {
        router.push(`/groups/${result.data?.id}`);
      }
      setSubmitting(false);
    },
  });

  return (
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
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
        <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
          {mode === 'create' ? 'Create Group' : 'Join Group'}
        </h1>
      </div>

      {/* Mode Toggle */}
      <div className="flex gap-2">
        <button
          onClick={() => { setMode('create'); setError(''); }}
          className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all"
          style={{
            background: mode === 'create'
              ? 'linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))'
              : 'var(--surface)',
            color: mode === 'create' ? 'white' : 'var(--muted)',
            border: `1px solid ${mode === 'create' ? 'transparent' : 'var(--border)'}`,
          }}
        >
          <Users size={14} className="inline mr-1.5" />
          Create
        </button>
        <button
          onClick={() => { setMode('join'); setError(''); }}
          className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all"
          style={{
            background: mode === 'join'
              ? 'linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))'
              : 'var(--surface)',
            color: mode === 'join' ? 'white' : 'var(--muted)',
            border: `1px solid ${mode === 'join' ? 'transparent' : 'var(--border)'}`,
          }}
        >
          <Hash size={14} className="inline mr-1.5" />
          Join
        </button>
      </div>

      {/* Error */}
      {error && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-3 rounded-xl text-sm text-center"
          style={{ background: 'rgba(255,107,107,0.1)', color: 'var(--color-danger)' }}
        >
          {error}
        </motion.div>
      )}

      {/* Create Form */}
      {mode === 'create' && (
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <Card>
            <form onSubmit={createFormik.handleSubmit} className="space-y-4">
              <Input
                label="Group Name"
                placeholder="e.g., Flatmates Dortmund"
                icon={<Users size={18} />}
                {...createFormik.getFieldProps('name')}
                error={createFormik.touched.name ? createFormik.errors.name : undefined}
              />
              <Input
                label="Description (optional)"
                placeholder="What's this group for?"
                {...createFormik.getFieldProps('description')}
              />
              <Button type="submit" fullWidth size="lg" loading={createFormik.isSubmitting}>
                Create Group
              </Button>
            </form>
          </Card>
        </motion.div>
      )}

      {/* Join Form */}
      {mode === 'join' && (
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <Card>
            <form onSubmit={joinFormik.handleSubmit} className="space-y-4">
              <Input
                label="Invite Code"
                placeholder="Paste invite code here"
                icon={<Hash size={18} />}
                {...joinFormik.getFieldProps('inviteCode')}
                error={joinFormik.touched.inviteCode ? joinFormik.errors.inviteCode : undefined}
              />
              <Button type="submit" fullWidth size="lg" loading={joinFormik.isSubmitting}>
                Join Group
              </Button>
            </form>
          </Card>

          <p className="text-xs text-center mt-3" style={{ color: 'var(--muted)' }}>
            Ask a group member to share their invite code
          </p>
        </motion.div>
      )}
    </div>
  );
}
