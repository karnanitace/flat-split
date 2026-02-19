'use client';

import React from 'react';
import { motion } from 'framer-motion';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  padding?: 'sm' | 'md' | 'lg';
  animated?: boolean;
}

const paddings = {
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
};

export default function Card({
  children,
  className = '',
  onClick,
  padding = 'md',
  animated = true,
}: CardProps) {
  const Comp = animated ? motion.div : 'div';
  const animationProps = animated
    ? {
        whileTap: onClick ? { scale: 0.98 } : undefined,
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.3 },
      }
    : {};

  return (
    <Comp
      className={`rounded-2xl ${paddings[padding]} ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
      }}
      onClick={onClick}
      {...animationProps}
    >
      {children}
    </Comp>
  );
}
