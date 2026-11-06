'use client';

import React from 'react';
import BottomNav from './BottomNav';

interface MobileShellProps {
  children: React.ReactNode;
}

export default function MobileShell({ children }: MobileShellProps) {
  return (
    <div className="shell">
      <BottomNav />
      <main className="shell__main">{children}</main>
    </div>
  );
}
