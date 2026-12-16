// articles -> articles. Kunci alamiah: slug (unik). authorId ObjectId -> email.
import { baris, capWaktu, enumAtau, idStr, refUserOpsional, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'articles';
export const TABEL = 'articles';

export function konversi(doc, ctx) {
    return [
        baris(
            'articles',
            upsert('articles', {
                title: str(doc.title),
                slug: str(doc.slug),
                excerpt: str(doc.excerpt ?? ''),
                content: str(doc.content ?? ''),
                cover_url: doc.coverUrl ? str(doc.coverUrl) : null,
                status: enumAtau(doc.status, ['draft', 'published'], 'draft'),
                published_at: tglAtauNull(doc.publishedAt),
                author_id: refUserOpsional(ctx, idStr(doc.authorId)),
                ...capWaktu(doc),
            }),
        ),
    ];
}
