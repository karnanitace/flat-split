import React from 'react';

/** The ÷ from the FlatSplit receipt logo, drawn as a mark. */
export function Mark({ className = '' }: { className?: string }) {
  return (
    <svg className={`wordmark__mark ${className}`} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="10" fill="currentColor" />
      <g style={{ fill: 'var(--mark-glyph, var(--color-paper))' }}>
        <circle cx="32" cy="18" r="5.5" />
        <rect x="13" y="29" width="38" height="6" />
        <circle cx="32" cy="46" r="5.5" />
      </g>
    </svg>
  );
}

export default function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`wordmark ${className}`}>
      <Mark />
      FlatSplit
    </span>
  );
}
