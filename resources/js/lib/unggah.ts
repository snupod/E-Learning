/**
 * Alur unggah media browser (port `presignUpload` + PUT lama): minta presign ke
 * API media, letakkan berkas langsung ke penyimpanan lewat URL presign, lalu
 * kembalikan key objek (`<jenis>/<uuid>.<ext>`) untuk disimpan di data bisnis.
 */

export interface PresignUnggahan {
    key: string;
    url: string;
    expires_in: number;
    kind: string;
}

async function pesanGalat(res: Response): Promise<string> {
    try {
        const data = (await res.json()) as {
            message?: string | string[];
            errors?: Record<string, string | string[]>;
        };
        const mentah = data.message ?? Object.values(data.errors ?? {})[0];
        if (Array.isArray(mentah)) return mentah.join('; ');
        if (mentah) return mentah;
    } catch {
        // Bukan JSON galat standar.
    }
    return `HTTP ${res.status}`;
}

/** `POST /api/media/presign-upload` untuk satu berkas. */
export async function presignUnggahan(kind: string, file: File): Promise<PresignUnggahan> {
    const res = await fetch('/api/media/presign-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            kind,
            filename: file.name,
            content_type: file.type || 'application/octet-stream',
            size: file.size,
        }),
    });
    if (!res.ok) throw new Error(await pesanGalat(res));
    return (await res.json()) as PresignUnggahan;
}

/** Letakkan berkas ke URL presign (PUT langsung, Content-Type harus sama saat presign). */
export async function letakkanBerkas(presign: PresignUnggahan, file: File): Promise<void> {
    const put = await fetch(presign.url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
    });
    if (!put.ok) throw new Error(`Unggah berkas gagal (HTTP ${put.status}).`);
}

/** Presign + PUT; hasilkan key objek. */
export async function unggahBerkas(kind: string, file: File): Promise<string> {
    const presign = await presignUnggahan(kind, file);
    await letakkanBerkas(presign, file);
    return presign.key;
}

/** `POST /api/media/complete-thumbnail`: antrekan pembuatan varian dan ambil key varian utama. */
export async function selesaikanThumbnail(key: string): Promise<string> {
    const res = await fetch('/api/media/complete-thumbnail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ key }),
    });
    if (!res.ok) throw new Error(await pesanGalat(res));
    return ((await res.json()) as { key: string }).key;
}

/** URL publik media dari key (`image/…` → `/api/media/raw/image/…`); URL penuh dibiarkan. */
export function urlMedia(value: string): string {
    if (!value || value.startsWith('http') || value.startsWith('/')) return value;
    return `/api/media/raw/${value}`;
}
