'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import BankDetailsSection from '@/components/profile/BankDetailsSection';
import PageHeader from '@/components/layout/PageHeader';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { Mark } from '@/components/ui/Wordmark';
import { LogOut } from 'lucide-react';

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

  if (loading) return <PageSkeleton />;

  return (
    <div className="page page--narrow">
      <PageHeader title="Profile" />

      <div className="flex items-center gap-4 min-w-0">
        <Avatar name={profile?.name || 'User'} src={profile?.avatar_url} size="lg" />
        <div className="min-w-0">
          <h2 className="text-xl">{profile?.name || 'User'}</h2>
          <p className="truncate text-sm text-muted">{profile?.email}</p>
        </div>
      </div>

      <div>
        <section className="setting" aria-labelledby="profile-account">
          <h2 id="profile-account">Account</h2>
          <dl className="setting__rows m-0">
            <div className="setting__row">
              <dt className="setting__term">Name</dt>
              <dd className="setting__value m-0">{profile?.name}</dd>
            </div>
            <div className="setting__row">
              <dt className="setting__term">Email</dt>
              <dd className="setting__value m-0">{profile?.email}</dd>
            </div>
          </dl>
        </section>

        {profile && <BankDetailsSection userId={profile.id} defaultName={profile.name} />}

        <section className="setting" aria-labelledby="profile-appearance">
          <h2 id="profile-appearance">Appearance</h2>
          <div className="setting__rows">
            <div className="setting__row">
              <span id="dark-mode-label">Dark mode</span>
              <button
                type="button"
                role="switch"
                aria-checked={darkMode}
                aria-labelledby="dark-mode-label"
                className="switch"
                onClick={toggleDarkMode}
              />
            </div>
          </div>
        </section>

        <section className="setting" aria-labelledby="profile-about">
          <h2 id="profile-about">About</h2>
          <div className="setting__rows">
            <div className="setting__row">
              <span className="wordmark">
                <Mark />
                FlatSplit
              </span>
              <span className="setting__term">Version 1.0.0</span>
            </div>
          </div>
        </section>

        <section className="setting" aria-label="Sign out">
          <span aria-hidden="true" />
          <div>
            <Button variant="danger" onClick={signOut}>
              <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
