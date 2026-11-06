'use client';

import React from 'react';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const pixels = { xs: 24, sm: 28, md: 36, lg: 64 };

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function Avatar({ name, src, size = 'md', className = '' }: AvatarProps) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        width={pixels[size]}
        height={pixels[size]}
        className={`avatar avatar--${size} ${className}`}
      />
    );
  }

  return (
    <span className={`avatar avatar--${size} ${className}`} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}
