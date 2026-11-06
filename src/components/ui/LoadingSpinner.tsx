'use client';

import React from 'react';

export default function LoadingSpinner({ size = 24 }: { size?: number }) {
  return (
    <div className="flex items-center py-8 text-ink-2" role="status" aria-label="Loading">
      <span className="spinner keep-motion" style={{ fontSize: size }} aria-hidden="true" />
    </div>
  );
}
