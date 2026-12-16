// categories -> categories. Kunci alamiah: slug (unik).
import { baris, capWaktu, str, upsert } from '../lib.mjs';

export const KOLEKSI = 'categories';
export const TABEL = 'categories';

export function konversi(doc) {
    return [
        baris(
            'categories',
            upsert('categories', {
                name: str(doc.name),
                slug: str(doc.slug),
                description: str(doc.description ?? ''),
                ...capWaktu(doc),
            }),
        ),
    ];
}
