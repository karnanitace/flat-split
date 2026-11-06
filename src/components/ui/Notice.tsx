import React from 'react';
import { AlertCircle } from 'lucide-react';

export default function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="notice" role="alert">
      <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
