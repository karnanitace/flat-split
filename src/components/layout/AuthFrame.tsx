import React from 'react';
import Wordmark from '@/components/ui/Wordmark';

export default function AuthFrame({ tagline, children }: { tagline: string; children: React.ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth__aside">
        <Wordmark />
        <p className="auth__tagline">{tagline}</p>
      </aside>
      <main className="auth__main">
        <div className="auth__panel">{children}</div>
      </main>
    </div>
  );
}
