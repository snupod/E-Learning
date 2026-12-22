import type { ReactNode } from 'react';

import { cn } from '../../lib/utils';

interface PanelProps {
    children: ReactNode;
    className?: string;
    /** Label kecil di kepala kartu ala Histudy meta. */
    label?: string;
    onClick?: () => void;
}

/**
 * Port `Panel` dari apps/web/src/components/ui/Panel.tsx: kartu seragam
 * (putih, radius 12px, border tipis, shadow lembut). Warna var(--*) lama
 * diganti nilai heks palet yang sama.
 */
export function Panel({ children, className, label, onClick }: PanelProps) {
    return (
        <div
            onClick={onClick}
            className={cn(
                'relative min-w-0 rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm transition duration-300',
                label && 'pt-5',
                onClick && 'cursor-pointer hover:-translate-y-1 hover:shadow-md',
                className,
            )}
        >
            {children}
            {label && (
                <span className="absolute -top-2.5 left-4 z-10 rounded-full bg-[#2f57ef] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.12em] text-white uppercase">
                    {label}
                </span>
            )}
        </div>
    );
}

type ChipTone = 'brand' | 'violet' | 'danger' | 'ok' | 'gray';

const TONES: Record<ChipTone, string> = {
    brand: 'bg-[#eef2ff] text-[#2f57ef]',
    violet: 'bg-violet-50 text-violet-600',
    danger: 'bg-rose-50 text-rose-600',
    ok: 'bg-emerald-50 text-emerald-600',
    gray: 'bg-[#ebeffa] text-[#556475]',
};

/** Chip status ala adinusa (Beginner / Gratis / Rp 89.000 …). */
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
                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] leading-none font-semibold',
                TONES[tone],
                className,
            )}
        >
            {children}
        </span>
    );
}
