'use client';

import React from 'react';
import { motion } from 'motion/react';

interface BorderBeamProps {
  className?: string;
  duration?: number;
  colorFrom?: string;
  colorTo?: string;
}

export function BorderBeam({
  className = '',
  duration = 5,
  colorFrom = '#38bdf8',
  colorTo = '#818cf8',
}: BorderBeamProps) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className}`}
    >
      <motion.div
        className="absolute -inset-[120%] opacity-70"
        style={{
          background: `conic-gradient(from 0deg, transparent 0deg, ${colorFrom} 60deg, ${colorTo} 120deg, transparent 180deg)`,
        }}
        animate={{ rotate: 360 }}
        transition={{
          repeat: Number.POSITIVE_INFINITY,
          ease: 'linear',
          duration,
        }}
      />
      <div className="absolute inset-[1.5px] rounded-[inherit] bg-slate-950/95 dark:bg-slate-950/95" />
    </div>
  );
}
