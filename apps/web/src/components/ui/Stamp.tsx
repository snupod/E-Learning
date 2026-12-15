import type { ReactNode } from 'react';
import { cn } from '../../lib/utils.js';

type StampTone = 'draft' | 'review' | 'terbit' | 'ditolak' | 'gratis' | 'berbayar' | 'info';

const TONES: Record<StampTone, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-slate-700/40 dark:text-slate-300',
  review: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  terbit: 'bg-[var(--chip)] text-[var(--accent)]',
  ditolak: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  gratis: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  berbayar: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  info: 'bg-slate-100 text-slate-600 dark:bg-slate-700/40 dark:text-slate-300',
};

/** Chip status pill (tanpa stempel miring) ala adinusa. */
export function Stamp({
  tone,
  children,
  className,
}: {
  tone: StampTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.06em]',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
