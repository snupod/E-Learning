import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Port `cn` dari apps/web/src/lib/utils.ts. */
export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
}

/**
 * Port `formatIDR` (utils.ts lama) dengan nama kontrak gelombang ini.
 * Contoh keluaran id-ID: "Rp 89.000".
 */
export function formatRupiah(value: number): string {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(value);
}

/** Alias nama lama agar port halaman lama mudah dicocokkan. */
export const formatIDR = formatRupiah;

/**
 * Tanggal absolut ala inline lama (`toLocaleDateString('id-ID', …)`),
 * mis. "12 Des 2026". Menerima ISO string atau Date; invalid → "".
 */
export function formatTanggal(value: string | Date): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Tanggal relatif singkat: "baru saja", "5 menit lalu", "3 hari lalu"; >30 hari → absolut. */
export function tanggalRelatif(value: string | Date): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';

    const diffMs = Date.now() - date.getTime();
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 1) return 'baru saja';
    if (minutes < 60) return `${minutes} menit lalu`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} jam lalu`;

    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} hari lalu`;

    return formatTanggal(date);
}

/** Port `formatDuration` dari utils.ts lama: detik → "m:ss", 0 → "". */
export function formatDuration(sec: number): string {
    if (!sec) return '';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

/** URL tampil media: URL http apa adanya, selain itu key media lewat raw publik. */
export function mediaSrc(key: string | null | undefined): string {
    if (!key) return '';
    return key.startsWith('http') ? key : `/api/media/raw/${key}`;
}

/** Port `slugifyClient` dari AdminArticleEditor lama (persis algoritme yang sama). */
export function slugify(value: string): string {
    return value
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '')
        .slice(0, 120);
}
