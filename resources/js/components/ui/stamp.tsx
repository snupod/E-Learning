import type { ReactNode } from 'react';

import { cn } from '../../lib/utils';

type StampTone = 'draft' | 'review' | 'terbit' | 'ditolak' | 'gratis' | 'berbayar' | 'info';

const TONES: Record<StampTone, string> = {
    draft: 'bg-slate-100 text-slate-600',
    review: 'bg-amber-100 text-amber-700',
    terbit: 'bg-[#eef2ff] text-[#2f57ef]',
    ditolak: 'bg-rose-100 text-rose-600',
    gratis: 'bg-emerald-100 text-emerald-700',
    berbayar: 'bg-violet-100 text-violet-700',
    info: 'bg-slate-100 text-slate-600',
};

/**
 * Tone Stamp untuk status kursus/pembayaran/sertifikat yang umum
 * (satu definisi untuk halaman admin, mentor, dan pembayaran).
 */
export function statusTone(status: string): StampTone {
    switch (status) {
        case 'published':
        case 'settlement':
        case 'issued':
        case 'paid':
        case 'active':
            return 'terbit';
        case 'pending_review':
        case 'pending':
        case 'review':
        case 'refund':
            return 'review';
        case 'rejected':
        case 'expire':
        case 'cancel':
        case 'deny':
        case 'expired':
        case 'ditolak':
            return 'ditolak';
        case 'draft':
            return 'draft';
        default:
            return 'info';
    }
}

/**
 * Port `Stamp` dari apps/web/src/components/ui/Stamp.tsx: chip status pill
 * (tanpa stempel miring) ala adinusa. Varian gelap lama dibuang karena
 * aplikasi ini belum punya mode gelap.
 */
export function Stamp({ tone, children, className }: { tone: StampTone; children: ReactNode; className?: string }) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] leading-none font-bold tracking-[0.06em] uppercase',
                TONES[tone],
                className,
            )}
        >
            {children}
        </span>
    );
}
