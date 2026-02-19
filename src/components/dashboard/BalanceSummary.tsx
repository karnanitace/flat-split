'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { formatCurrency } from '@/lib/balances';

interface BalanceSummaryProps {
  owed: number;
  owing: number;
}

export default function BalanceSummary({ owed, owing }: BalanceSummaryProps) {
  const net = owed - owing;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4 }}
      className="rounded-3xl p-5 relative overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))',
      }}
    >
      {/* Decorative circles */}
      <div
        className="absolute -top-8 -right-8 w-32 h-32 rounded-full opacity-10"
        style={{ background: 'white' }}
      />
      <div
        className="absolute -bottom-4 -left-4 w-20 h-20 rounded-full opacity-10"
        style={{ background: 'white' }}
      />

      <p className="text-white/70 text-xs font-medium mb-1">Overall Balance</p>
      <motion.h2
        key={net}
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="text-3xl font-bold text-white mb-4"
      >
        {net >= 0 ? '+' : ''}{formatCurrency(net)}
      </motion.h2>

      <div className="flex gap-4">
        <div className="flex-1 rounded-2xl p-3" style={{ background: 'rgba(255,255,255,0.15)' }}>
          <p className="text-white/60 text-[10px] font-medium mb-0.5">You are owed</p>
          <motion.p
            key={owed}
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            className="text-white font-bold text-sm"
          >
            {formatCurrency(owed)}
          </motion.p>
        </div>
        <div className="flex-1 rounded-2xl p-3" style={{ background: 'rgba(255,255,255,0.15)' }}>
          <p className="text-white/60 text-[10px] font-medium mb-0.5">You owe</p>
          <motion.p
            key={owing}
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            className="text-white font-bold text-sm"
          >
            {formatCurrency(owing)}
          </motion.p>
        </div>
      </div>
    </motion.div>
  );
}
