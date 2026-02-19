'use client';

import React from 'react';
import MobileShell from './MobileShell';

export default function MobileShellWrapper({ children }: { children: React.ReactNode }) {
  return <MobileShell>{children}</MobileShell>;
}
