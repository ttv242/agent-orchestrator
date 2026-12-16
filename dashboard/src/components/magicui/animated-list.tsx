'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface AnimatedListItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  tone?: 'add' | 'change' | 'remove' | 'info';
}

const TONE_STYLES: Record<NonNullable<AnimatedListItem['tone']>, string> = {
  add: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  change: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  remove: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  info: 'border-slate-700 dark:border-slate-700 bg-slate-800/70 dark:bg-slate-800/70 text-slate-300 dark:text-slate-300',
};

export function AnimatedList({ items }: { items: AnimatedListItem[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((item) => {
          const tone = item.tone ?? 'info';
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, x: 14, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -12, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="flex items-center justify-between gap-2 rounded-md border border-slate-800 dark:border-slate-800 bg-slate-900/90 dark:bg-slate-900/90 px-2.5 py-1.5 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-slate-100 dark:text-slate-100">
                  {item.title}
                </div>
                <div className="truncate text-[11px] text-slate-400 dark:text-slate-400">
                  {item.subtitle}
                </div>
              </div>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${TONE_STYLES[tone]}`}
              >
                {item.badge}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
