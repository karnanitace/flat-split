'use client';

import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export default function Card({ children, className = '', onClick }: CardProps) {
  if (onClick) {
    return (
      <button type="button" className={`panel ${className}`} onClick={onClick}>
        {children}
      </button>
    );
  }
  return <div className={`panel ${className}`}>{children}</div>;
}
