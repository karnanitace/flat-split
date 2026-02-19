'use client';

import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, className = '', ...props }, ref) => {
    return (
      <div className="w-full">
        {label && (
          <label
            className="block text-xs font-medium mb-1.5 pl-1"
            style={{ color: 'var(--muted)' }}
          >
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <div
              className="absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            >
              {icon}
            </div>
          )}
          <input
            ref={ref}
            className={`
              w-full rounded-2xl px-4 py-3 text-sm outline-none transition-all
              focus:ring-2 focus:ring-[var(--color-primary)]/30
              ${icon ? 'pl-10' : ''}
              ${error ? 'ring-2 ring-[var(--color-danger)]/50' : ''}
              ${className}
            `}
            style={{
              background: 'var(--surface)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
            {...props}
          />
        </div>
        {error && (
          <p className="text-xs mt-1 pl-1" style={{ color: 'var(--color-danger)' }}>
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
export default Input;
