import type { ReactNode } from 'react';
import { cn } from '../../lib/utils.js';

interface PanelProps {
  children: ReactNode;
  className?: string;
  /** label kecil di kepala kartu ala Histudy meta */
  label?: string;
  onClick?: () => void;
}

/** Kartu seragam ala adinusa.id: putih, radius 12px, border tipis, shadow lembut. */
export function Panel({ children, className, label, onClick }: PanelProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'relative min-w-0 rounded-[12px] border border-[var(--line)] bg-[var(--card)] shadow-[var(--shadow-card)] transition duration-300',
        label && 'pt-5',
        onClick && 'cursor-pointer hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]',
        className,
      )}
    >
      {children}
      {label && (
        <span className="absolute -top-2.5 left-4 z-10 rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-white">
          {label}
        </span>
      )}
    </div>
  );
}

type ChipTone = 'brand' | 'violet' | 'danger' | 'ok' | 'gray';

const TONES: Record<ChipTone, string> = {
  brand: 'bg-[var(--chip)] text-[var(--accent)]',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  danger: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  ok: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  gray: 'bg-[var(--bg-soft)] text-[var(--fg-soft)]',
};

/** Chip status ala adinusa (Beginner / Gratis / Rp 89.000 …) */
export function Chip({
  tone = 'brand',
  children,
  className,
}: {
  tone?: ChipTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
