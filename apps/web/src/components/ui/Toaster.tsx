import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import { dismissToast, subscribeToast, type ToastItem } from '../../lib/toast.js';

/** Container notifikasi toast (alert pop-up) ala shadcn, melayang di pojok layar. */
export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => subscribeToast(setItems), []);

  if (items.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 top-4 z-[200] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:right-6 sm:top-6"
      aria-live="polite"
      aria-relevant="additions"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role="alert"
          className={cn(
            'pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-lg border px-4 py-3 pr-10 text-sm shadow-lg backdrop-blur-sm animate-in fade-in slide-in-from-top-2',
            t.variant === 'default' &&
              'border-[var(--line-strong)] bg-[var(--card)] text-[var(--fg)]',
            t.variant === 'destructive' &&
              'border-[var(--stamp)]/40 bg-[var(--stamp)]/10 text-[var(--stamp)]',
            t.variant === 'success' &&
              'border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent-hard)]',
          )}
        >
          <p className="min-w-0 flex-1 break-words leading-relaxed">{t.message}</p>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="absolute right-2 top-2 rounded p-1 opacity-70 transition hover:opacity-100 focus:outline-none"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
