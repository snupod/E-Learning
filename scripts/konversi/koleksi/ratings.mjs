// ratings -> reviews. Kunci: (user_id, course_id) unik.
import { baris, capWaktu, num, refCourse, refUser, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'ratings';
export const TABEL = 'reviews';

export function konversi(doc, ctx) {
    return [
        baris(
            'reviews',
            upsert('reviews', {
                rating: num(doc.rating),
                review: str(doc.review ?? ''),
                mentor_reply: str(doc.mentorReply ?? ''),
                replied_at: tglAtauNull(doc.repliedAt),
                course_id: refCourse(ctx, doc.courseId),
                user_id: refUser(ctx, doc.userId),
                ...capWaktu(doc),
            }),
        ),
    ];
}
