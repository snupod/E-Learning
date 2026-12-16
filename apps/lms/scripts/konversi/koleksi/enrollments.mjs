// enrollments -> enrollments. Kunci alamiah: (user email, course slug) unik.
import {
    baris,
    capWaktu,
    enumAtau,
    num,
    refCourse,
    refLectureOpsional,
    refUser,
    tglAtauNull,
    upsert,
} from '../lib.mjs';

export const KOLEKSI = 'enrollments';
export const TABEL = 'enrollments';

export function konversi(doc, ctx) {
    return [
        baris(
            'enrollments',
            upsert('enrollments', {
                user_id: refUser(ctx, doc.userId),
                course_id: refCourse(ctx, doc.courseId),
                source: enumAtau(doc.source, ['free', 'purchased', 'manual'], 'free'),
                progress_percent: num(doc.progressPercent),
                last_lecture_id: refLectureOpsional(ctx, doc.lastLectureId),
                completed_at: tglAtauNull(doc.completedAt),
                ...capWaktu(doc),
            }),
        ),
    ];
}
