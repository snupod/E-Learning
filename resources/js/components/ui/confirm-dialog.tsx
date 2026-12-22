import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '../../lib/utils';
import { Button } from './button';

interface ConfirmOptions {
    title: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    /** true = tombol konfirmasi merah (aksi destruktif). */
    danger?: boolean;
}

interface ActiveConfirm extends ConfirmOptions {
    resolve: (v: boolean) => void;
}

/** Jembatan global: fungsi confirmDialog() bisa dipanggil dari mana pun. */
let push: ((c: ActiveConfirm) => void) | null = null;

/**
 * Port `ConfirmDialog` dari apps/web/src/components/ui/ConfirmDialog.tsx:
 * dialog konfirmasi bergaya aplikasi (pengganti window.confirm bawaan browser).
 * Contoh: if (await confirmDialog({ title: 'Hapus materi?', danger: true })) …
 */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
        if (push) push({ ...opts, resolve });
        else resolve(false);
    });
}

/** Pasang sekali di root aplikasi (sejajar <Toaster />). */
export function ConfirmHost() {
    const [active, setActive] = useState<ActiveConfirm | null>(null);
    push = (c) => setActive(c);

    const close = (v: boolean) => {
        active?.resolve(v);
        setActive(null);
    };

    useEffect(() => {
        if (!active) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') close(false);
        };
        document.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = prev;
        };
    }, [active]);

    if (!active) return null;
    return createPortal(
        <div className="fixed inset-0 z-[110] grid place-items-center p-4" role="dialog" aria-modal="true">
            <button
                aria-label="Tutup"
                onClick={() => close(false)}
                className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[2px]"
            />
            <div className="relative w-full max-w-md rounded-2xl border border-[#e6e3f1] bg-white p-6 shadow-xl">
                <h2 className="text-base font-extrabold">{active.title}</h2>
                {active.message && <p className="mt-2 text-sm whitespace-pre-line text-[#556475]">{active.message}</p>}
                <div className="mt-5 flex items-center justify-end gap-2">
                    <Button variant="ghost" className="text-xs" onClick={() => close(false)}>
                        {active.cancelText ?? 'Batal'}
                    </Button>
                    <Button
                        className={cn('text-xs', active.danger && '!bg-rose-600 hover:!bg-rose-500')}
                        onClick={() => close(true)}
                    >
                        {active.confirmText ?? 'Konfirmasi'}
                    </Button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
