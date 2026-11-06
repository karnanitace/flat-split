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
import { Eye, EyeOff, Mail } from 'lucide-react';

const signupSchema = Yup.object({
  name: Yup.string().min(2, 'Min 2 characters').required('Name is required'),
  email: Yup.string().email('Invalid email').required('Email is required'),
  password: Yup.string().min(6, 'Min 6 characters').required('Password is required'),
  confirmPassword: Yup.string()
    .oneOf([Yup.ref('password')], 'Passwords must match')
    .required('Confirm your password'),
});

export default function SignupPage() {
  const { signUp, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const formik = useFormik({
    initialValues: { name: '', email: '', password: '', confirmPassword: '' },
    validationSchema: signupSchema,
    onSubmit: async (values, { setSubmitting }) => {
      setError('');
      const { error } = await signUp(values.email, values.password, values.name);
      if (error) {
        setError(error);
      }
      // If no error and signUp didn't auto-redirect (email confirmation is on),
      // show the "check your email" screen
      setSubmitting(false);
    },
  });

  if (success) {
    return (
      <AuthFrame tagline="Start splitting bills fairly">
        <Mail size={24} strokeWidth={1.75} className="text-accent" aria-hidden="true" />
        <h1>Check your email</h1>
        <p className="text-ink-2">
          We sent a confirmation link to <strong className="font-medium">{formik.values.email}</strong>.
        </p>
        <Button onClick={() => router.push('/login')} variant="secondary" fullWidth>
          Back to login
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame tagline="Start splitting bills fairly">
      <h1>Create account</h1>

      <form onSubmit={formik.handleSubmit} className="stack">
        {error && <Notice>{error}</Notice>}

        <Input
          label="Full name"
          type="text"
          autoComplete="name"
          placeholder="Your name"
          {...formik.getFieldProps('name')}
          error={formik.touched.name ? formik.errors.name : undefined}
        />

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

        <Input
          label="Confirm password"
          type="password"
          placeholder="••••••••"
          {...formik.getFieldProps('confirmPassword')}
          error={formik.touched.confirmPassword ? formik.errors.confirmPassword : undefined}
        />

        <Button type="submit" fullWidth size="lg" loading={formik.isSubmitting}>
          Create account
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

      <p className="text-sm text-ink-2">
        Already have an account?{' '}
        <Link href="/login" className="link">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
