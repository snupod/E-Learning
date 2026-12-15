import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils.js';

/** Modal ala dialog shadcn: overlay, tutup dengan klik di luar / Escape, kunci scroll body.
 * fit="auto": tinggi panel mengikuti isi (untuk dialog pendek, tanpa ruang kosong). */
export function Dialog({
  open,
  onClose,
  children,
  fit = 'fixed',
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  fit?: 'fixed' | 'auto' | 'tall';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  // Portal ke body (seperti Dialog Radix/shadcn) supaya tidak ter-confine
  // di dalam stacking context sidebar dan selalu di atas konten halaman.
  return createPortal(
    <div
      className="fixed inset-0 z-[100] grid place-items-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan akun"
    >
      <button
        aria-label="Tutup"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[2px]"
      />
      <div
        className={cn(
          'dialog-pop relative flex w-full min-w-0 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)]',
          fit === 'auto'
            ? 'h-auto max-h-[min(640px,calc(100dvh-2rem))] max-w-2xl'
            : fit === 'tall'
              ? 'h-[min(760px,calc(100dvh-1rem))] max-w-[980px]'
              : 'h-[min(640px,calc(100dvh-1rem))] max-w-[980px] sm:h-[min(640px,92dvh)]',
          'shadow-[var(--shadow-lift)]',
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function DialogCloseBtn({ onClose }: { onClose: () => void }) {
  return (
    <button
      onClick={onClose}
      aria-label="Tutup"
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]"
    >
      <X className="size-4" />
    </button>
  );
}
