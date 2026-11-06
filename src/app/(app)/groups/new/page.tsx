'use client';

import React, { useState } from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { useRouter } from 'next/navigation';
import { createGroup, joinGroup } from '@/app/actions/expenses';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Notice from '@/components/ui/Notice';
import Segmented from '@/components/ui/Segmented';
import PageHeader from '@/components/layout/PageHeader';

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

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  return (
    <div className="page page--narrow">
      <PageHeader
        title={mode === 'create' ? 'Create group' : 'Join group'}
        backHref="/groups"
        backLabel="Back to groups"
      />

      <div className="stack max-w-md">
        <Segmented
          label="Create or join a group"
          options={[
            { value: 'create', label: 'Create' },
            { value: 'join', label: 'Join' },
          ]}
          value={mode}
          onChange={switchMode}
        />

        {error && <Notice>{error}</Notice>}

        {mode === 'create' && (
          <form onSubmit={createFormik.handleSubmit} className="stack">
            <Input
              label="Group name"
              placeholder="e.g., Flatmates Dortmund"
              {...createFormik.getFieldProps('name')}
              error={createFormik.touched.name ? createFormik.errors.name : undefined}
            />
            <Input
              label="Description (optional)"
              placeholder="What's this group for?"
              {...createFormik.getFieldProps('description')}
            />
            <Button type="submit" fullWidth size="lg" loading={createFormik.isSubmitting}>
              Create group
            </Button>
          </form>
        )}

        {mode === 'join' && (
          <form onSubmit={joinFormik.handleSubmit} className="stack">
            <Input
              label="Invite code"
              placeholder="Paste invite code here"
              {...joinFormik.getFieldProps('inviteCode')}
              error={joinFormik.touched.inviteCode ? joinFormik.errors.inviteCode : undefined}
            />
            <Button type="submit" fullWidth size="lg" loading={joinFormik.isSubmitting}>
              Join group
            </Button>
            <p className="text-sm text-muted">Ask a group member to share their invite code.</p>
          </form>
        )}
      </div>
    </div>
  );
}
