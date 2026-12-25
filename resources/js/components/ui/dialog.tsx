import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '../../lib/utils';

const SELEKTOR_FOKUS =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal sederhana tanpa dependensi: overlay, Escape, jebakan fokus Tab,
 * `aria-modal`, kunci gulir halaman, dan pemulihan fokus saat ditutup.
 * Pengganti `Dialog` di aplikasi lama (Admin/Mentor) untuk form tambah/ubah.
 */
export function Dialog({
    open,
    onClose,
    title,
    subtitle,
    lebar = 'max-w-lg',
    children,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    /** Kelas lebar panel, mis. `max-w-2xl`. */
    lebar?: string;
    children: ReactNode;
}) {
    const panelRef = useRef<HTMLDivElement | null>(null);
    const onCloseRef = useRef(onClose);
    const judulId = useId();

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!open) return;
        const sebelumnya = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onCloseRef.current();
                return;
            }
            if (event.key !== 'Tab' || !panelRef.current) return;
            const fokusable = [...panelRef.current.querySelectorAll<HTMLElement>(SELEKTOR_FOKUS)];
            if (fokusable.length === 0) return;
            const pertama = fokusable[0];
            const terakhir = fokusable[fokusable.length - 1];
            if (event.shiftKey && document.activeElement === pertama) {
                event.preventDefault();
                terakhir.focus();
            } else if (!event.shiftKey && document.activeElement === terakhir) {
                event.preventDefault();
                pertama.focus();
            }
        };
        document.addEventListener('keydown', onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        panelRef.current?.querySelector<HTMLElement>(SELEKTOR_FOKUS)?.focus();
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
            sebelumnya?.focus();
        };
    }, [open]);

    if (!open) return null;

    return createPortal(
        <div className="fixed inset-0 z-[100] overflow-y-auto" role="presentation">
            <div className="fixed inset-0 bg-[#192335]/60 backdrop-blur-[2px]" aria-hidden onClick={onClose} />
            <div className="relative flex min-h-full items-center justify-center p-3 sm:p-4">
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={judulId}
                    className={cn(
                        'relative z-10 my-auto w-full overflow-hidden rounded-2xl border border-[#d4dced] bg-white p-6 shadow-2xl',
                        lebar,
                    )}
                >
                    <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#e6e3f1] pb-4">
                        <div>
                            <h3 id={judulId} className="text-base font-extrabold text-[#192335]">
                                {title}
                            </h3>
                            {subtitle && (
                                <p className="mt-1 font-mono text-[10px] tracking-wider text-[#556475] uppercase">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup"
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#556475] transition hover:bg-[#ebeffa] hover:text-[#192335] focus-visible:ring-2 focus-visible:ring-[#2f57ef] focus-visible:outline-none"
                        >
                            <X className="size-4" aria-hidden />
                        </button>
                    </div>
                    {children}
                </div>
            </div>
        </div>,
        document.body,
    );
}
