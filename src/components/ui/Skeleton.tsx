'use client';

import React from 'react';

/** Rows in the shape of the ledger that is loading. */
export function LedgerSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ledger__item">
          <div className="ledger__row" aria-hidden="true">
            <span className="ledger__main grid gap-2">
              <span className="skeleton h-4 w-2/5" />
              <span className="skeleton h-3 w-1/4" />
            </span>
            <span className="skeleton h-4 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A title, a balance and a ledger: the first paint of any list screen. */
export function PageSkeleton() {
  return (
    <div className="page">
      <div className="stack" role="status" aria-label="Loading">
        <span className="skeleton h-8 w-48" aria-hidden="true" />
        <span className="skeleton h-14 w-64" aria-hidden="true" />
      </div>
      <LedgerSkeleton />
    </div>
  );
}
