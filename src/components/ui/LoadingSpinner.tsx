'use client';

import React from 'react';
import { motion } from 'framer-motion';

export default function LoadingSpinner({ size = 32 }: { size?: number }) {
  return (
    <div className="flex items-center justify-center py-8">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          border: '3px solid var(--border)',
          borderTopColor: 'var(--color-primary)',
        }}
      />
    </div>
  );
}
