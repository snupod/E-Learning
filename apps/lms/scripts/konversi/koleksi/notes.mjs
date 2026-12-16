// notes -> notes. Kunci: (user_id, course_id, lecture_id) unik.
import { baris, capWaktu, refCourse, refLecture, refUser, str, upsert } from '../lib.mjs';

export const KOLEKSI = 'notes';
export const TABEL = 'notes';

export function konversi(doc, ctx) {
    return [
        baris(
            'notes',
            upsert('notes', {
                user_id: refUser(ctx, doc.userId),
                course_id: refCourse(ctx, doc.courseId),
                lecture_id: refLecture(ctx, doc.lectureId),
                body: str(doc.body ?? ''),
                ...capWaktu(doc),
            }),
        ),
    ];
}
