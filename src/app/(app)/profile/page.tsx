'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Image from 'next/image';
import { LogOut, Moon, Sun, User, Mail, Shield } from 'lucide-react';

export default function ProfilePage() {
  const { profile, signOut, loading } = useAuth();
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    // Check initial preference
    const isDark = document.documentElement.classList.contains('dark') ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches &&
        !document.documentElement.classList.contains('light'));
    setDarkMode(isDark);
    if (isDark) document.documentElement.classList.add('dark');
  }, []);

  const toggleDarkMode = () => {
    const newDark = !darkMode;
    setDarkMode(newDark);
    if (newDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="px-4 pt-6 space-y-5">
      {/* Header */}
      <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
        Profile
      </h1>

      {/* Profile Card */}
      <Card>
        <div className="flex flex-col items-center py-4">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200 }}
          >
            <Avatar
              name={profile?.name || 'User'}
              src={profile?.avatar_url}
              size="lg"
              className="!w-20 !h-20 !text-2xl"
            />
          </motion.div>
          <h2 className="text-lg font-bold mt-3" style={{ color: 'var(--text)' }}>
            {profile?.name || 'User'}
          </h2>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            {profile?.email}
          </p>
        </div>
      </Card>

      {/* Settings */}
      <Card>
        <div className="space-y-1">
          {/* Dark Mode Toggle */}
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={toggleDarkMode}
            className="w-full flex items-center gap-3 p-3 rounded-xl transition-colors"
            style={{ background: 'transparent' }}
          >
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: darkMode ? 'rgba(253,203,110,0.1)' : 'rgba(108,92,231,0.1)' }}
            >
              {darkMode ? (
                <Sun size={18} style={{ color: 'var(--color-warning)' }} />
              ) : (
                <Moon size={18} style={{ color: 'var(--color-primary)' }} />
              )}
            </div>
            <span className="flex-1 text-left text-sm font-medium" style={{ color: 'var(--text)' }}>
              {darkMode ? 'Light Mode' : 'Dark Mode'}
            </span>
            <div
              className="w-11 h-6 rounded-full p-0.5 transition-colors"
              style={{ background: darkMode ? 'var(--color-primary)' : 'var(--border)' }}
            >
              <motion.div
                className="w-5 h-5 rounded-full"
                style={{ background: 'white' }}
                animate={{ x: darkMode ? 18 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            </div>
          </motion.button>

          {/* Profile Info */}
          <div className="flex items-center gap-3 p-3 rounded-xl">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(108,92,231,0.1)' }}
            >
              <User size={18} style={{ color: 'var(--color-primary)' }} />
            </div>
            <div className="flex-1">
              <p className="text-[10px]" style={{ color: 'var(--muted)' }}>Name</p>
              <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>
                {profile?.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(0,206,201,0.1)' }}
            >
              <Mail size={18} style={{ color: 'var(--color-secondary)' }} />
            </div>
            <div className="flex-1">
              <p className="text-[10px]" style={{ color: 'var(--muted)' }}>Email</p>
              <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>
                {profile?.email}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* App Info */}
      <Card padding="sm">
        <div className="flex items-center gap-3 p-2">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden"
          >
            <Image
              src="/flat_split_logo.png"
              alt="FlatSplit Logo"
              width={48}
              height={48}
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex-1">
            <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>FlatSplit</p>
            <p className="text-[10px]" style={{ color: 'var(--muted)' }}>Version 1.0.0</p>
          </div>
        </div>
      </Card>

      {/* Logout */}
      <Button variant="danger" fullWidth onClick={signOut}>
        <LogOut size={16} />
        Sign Out
      </Button>
    </div>
  );
}
