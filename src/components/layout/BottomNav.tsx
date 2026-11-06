'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Users, ScanLine, Activity, User } from 'lucide-react';
import Wordmark from '@/components/ui/Wordmark';

const navItems = [
  { href: '/', icon: Home, label: 'Home' },
  { href: '/groups', icon: Users, label: 'Groups' },
  { href: '/scan', icon: ScanLine, label: 'Scan' },
  { href: '/activity', icon: Activity, label: 'Activity' },
  { href: '/profile', icon: User, label: 'Profile' },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="nav" aria-label="Main">
      <div className="nav__inner">
        <Link href="/" className="nav__brand wordmark" aria-label="FlatSplit home">
          <Wordmark />
        </Link>
        <ul className="nav__list">
          {navItems.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="nav__link"
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
