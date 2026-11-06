'use client';

import React, { useState } from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import AuthFrame from '@/components/layout/AuthFrame';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Notice from '@/components/ui/Notice';
import { Eye, EyeOff } from 'lucide-react';

const loginSchema = Yup.object({
  email: Yup.string().email('Invalid email').required('Email is required'),
  password: Yup.string().min(6, 'Min 6 characters').required('Password is required'),
});

// Shared public accounts for portfolio visitors. These passwords are meant to be public.
const DEMO_ACCOUNTS = [
  { label: 'Demo user abc', email: 'abc@gmail.com', password: 'abc1234' },
  { label: 'Demo user xyz', email: 'xyz@gmail.com', password: 'xyz1234' },
];

export default function LoginPage() {
  const { signIn, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [demoLoading, setDemoLoading] = useState<string | null>(null);

  const signInAsDemo = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setError('');
    setDemoLoading(account.email);
    const { error } = await signIn(account.email, account.password);
    if (error) {
      setError(error);
      setDemoLoading(null);
    } else {
      router.push('/');
    }
  };

  const formik = useFormik({
    initialValues: { email: '', password: '' },
    validationSchema: loginSchema,
    onSubmit: async (values, { setSubmitting }) => {
      setError('');
      const { error } = await signIn(values.email, values.password);
      if (error) {
        setError(error);
      } else {
        router.push('/');
      }
      setSubmitting(false);
    },
  });

  return (
    <AuthFrame tagline="Split bills with your flatmates">
      <h1>Sign in</h1>

      <form onSubmit={formik.handleSubmit} className="stack">
        {error && <Notice>{error}</Notice>}

        <Input
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="your@email.com"
          {...formik.getFieldProps('email')}
          error={formik.touched.email ? formik.errors.email : undefined}
        />

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          placeholder="••••••••"
          {...formik.getFieldProps('password')}
          error={formik.touched.password ? formik.errors.password : undefined}
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="icon-btn"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
            </button>
          }
        />

        <Button type="submit" fullWidth size="lg" loading={formik.isSubmitting} disabled={demoLoading !== null}>
          Sign in
        </Button>
      </form>

      <div className="auth__or">or</div>

      <Button type="button" variant="secondary" fullWidth size="lg" onClick={signInWithGoogle}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
        Continue with Google
      </Button>

      <section className="auth__demo" aria-labelledby="demo-heading">
        <h2 id="demo-heading" className="text-sm">Just looking around?</h2>
        <p className="text-sm text-muted">
          Explore with a demo account, no sign-up needed. Both share one flat that other visitors can see. It resets every hour, and each account gets 2 receipt scans a day.
        </p>
        <div className="auth__demo-actions">
          {DEMO_ACCOUNTS.map((account) => (
            <Button
              key={account.email}
              variant="secondary"
              fullWidth
              loading={demoLoading === account.email}
              disabled={demoLoading !== null || formik.isSubmitting}
              onClick={() => signInAsDemo(account)}
            >
              {account.label}
            </Button>
          ))}
        </div>
      </section>

      <p className="text-sm text-ink-2">
        Don&apos;t have an account?{' '}
        <Link href="/signup" className="link">
          Sign up
        </Link>
      </p>
    </AuthFrame>
  );
}
