'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import BottomNav from './BottomNav';

interface MobileShellProps {
  children: React.ReactNode;
}

export default function MobileShell({ children }: MobileShellProps) {
  const pathname = usePathname();

  return (
    <div className="relative mx-auto max-w-md min-h-screen" style={{ background: 'var(--bg)' }}>
      <motion.main
        key={pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
        className="pb-24 min-h-screen"
      >
        {children}
      </motion.main>
      <BottomNav />
    </div>
  );
}
