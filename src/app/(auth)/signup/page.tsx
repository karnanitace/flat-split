'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { Mail, Lock, User, Eye, EyeOff } from 'lucide-react';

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
      <div className="min-h-screen flex flex-col justify-center px-6" style={{ background: 'var(--bg)' }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center max-w-sm mx-auto"
        >
          <div className="w-20 h-20 rounded-full mx-auto mb-4 flex items-center justify-center text-4xl"
            style={{ background: 'rgba(0,184,148,0.1)' }}>
            ✉️
          </div>
          <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--text)' }}>Check your email</h2>
          <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>
            We sent a confirmation link to <strong>{formik.values.email}</strong>
          </p>
          <Button onClick={() => router.push('/login')} variant="secondary" fullWidth>
            Back to Login
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-center px-6" style={{ background: 'var(--bg)' }}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-sm mx-auto"
      >
        {/* Header */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
            className="w-40 h-40 mx-auto mb-4"
          >
            <Image
              src="/flat_split_logo.png"
              alt="FlatSplit Logo"
              width={190}
              height={190}
              className="w-full h-full object-contain"
              priority
            />
          </motion.div>
          <h1 className="text-2xl font-bold gradient-text">Create Account</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            Start splitting bills fairly
          </p>
        </div>

        {/* Form */}
        <form onSubmit={formik.handleSubmit} className="space-y-4">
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

          <Input
            label="Full Name"
            type="text"
            placeholder="John Doe"
            icon={<User size={18} />}
            {...formik.getFieldProps('name')}
            error={formik.touched.name ? formik.errors.name : undefined}
          />

          <Input
            label="Email"
            type="email"
            placeholder="your@email.com"
            icon={<Mail size={18} />}
            {...formik.getFieldProps('email')}
            error={formik.touched.email ? formik.errors.email : undefined}
          />

          <div className="relative">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              icon={<Lock size={18} />}
              {...formik.getFieldProps('password')}
              error={formik.touched.password ? formik.errors.password : undefined}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-[34px]"
              style={{ color: 'var(--muted)' }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <Input
            label="Confirm Password"
            type="password"
            placeholder="••••••••"
            icon={<Lock size={18} />}
            {...formik.getFieldProps('confirmPassword')}
            error={formik.touched.confirmPassword ? formik.errors.confirmPassword : undefined}
          />

          <Button type="submit" fullWidth size="lg" loading={formik.isSubmitting}>
            Create Account
          </Button>
        </form>

        {/* Divider */}
        <div className="flex items-center my-6">
          <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
          <span className="px-3 text-xs" style={{ color: 'var(--muted)' }}>or</span>
          <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
        </div>

        {/* Google */}
        <Button
          type="button"
          variant="secondary"
          fullWidth
          size="lg"
          onClick={signInWithGoogle}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          Continue with Google
        </Button>

        {/* Link to Login */}
        <p className="text-center text-sm mt-6" style={{ color: 'var(--muted)' }}>
          Already have an account?{' '}
          <Link href="/login" className="font-semibold" style={{ color: 'var(--color-primary)' }}>
            Sign In
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
