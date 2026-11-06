import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
}

export default function PageHeader({ title, subtitle, backHref, backLabel = 'Back', actions }: PageHeaderProps) {
  return (
    <header className="page-head">
      <div className="page-head__main">
        {backHref && (
          <Link href={backHref} className="icon-btn icon-btn--back" aria-label={backLabel}>
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
        <div className="min-w-0">
          <h1>{title}</h1>
          {subtitle && <p className="page-head__sub">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </header>
  );
}
