// site_pages -> pages. Kunci alamiah: slug (unik). Nama tabel berganti (PERUBAHAN).
import { baris, capWaktu, str, upsert } from '../lib.mjs';

export const KOLEKSI = 'site_pages';
export const TABEL = 'pages';

export function konversi(doc) {
    return [
        baris(
            'pages',
            upsert('pages', {
                slug: str(doc.slug),
                title: str(doc.title ?? ''),
                content: str(doc.content ?? ''),
                ...capWaktu(doc),
            }),
        ),
    ];
}
