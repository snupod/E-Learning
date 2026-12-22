import { X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { dismissToast, subscribeToast, type ToastItem } from '../../lib/toast';
import { cn } from '../../lib/utils';

/**
 * Port `Toaster` dari apps/web/src/components/ui/Toaster.tsx: container
 * notifikasi toast ala shadcn yang melayang di pojok layar. Dipasang sekali
 * di AppLayout.
 */
export function Toaster() {
    const [items, setItems] = useState<ToastItem[]>([]);

    useEffect(() => subscribeToast(setItems), []);

    if (items.length === 0) return null;

    return (
        <div
            className="pointer-events-none fixed top-4 right-4 z-[200] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:top-6 sm:right-6"
            aria-live="polite"
            aria-relevant="additions"
        >
            {items.map((t) => (
                <div
                    key={t.id}
                    role="alert"
                    className={cn(
                        'pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-lg border px-4 py-3 pr-10 text-sm shadow-lg backdrop-blur-sm',
                        t.variant === 'default' && 'border-[#d4dced] bg-white text-[#192335]',
                        t.variant === 'destructive' && 'border-[#f4282d]/40 bg-[#f4282d]/10 text-[#f4282d]',
                        t.variant === 'success' && 'border-[#2f57ef]/40 bg-[#2f57ef]/10 text-[#2443c8]',
                    )}
                >
                    <p className="min-w-0 flex-1 leading-relaxed break-words">{t.message}</p>
                    <button
                        type="button"
                        onClick={() => dismissToast(t.id)}
                        className="absolute top-2 right-2 rounded p-1 opacity-70 transition hover:opacity-100 focus:outline-none"
                        aria-label="Tutup notifikasi"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            ))}
        </div>
    );
}
