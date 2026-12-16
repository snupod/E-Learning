// lecture_progress -> lecture_progress. Kunci: (enrollment_id, lecture_id) unik.
import { baris, capWaktu, num, refCourse, refEnrollment, refLecture, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'lecture_progress';
export const TABEL = 'lecture_progress';

export function konversi(doc, ctx) {
    return [
        baris(
            'lecture_progress',
            upsert('lecture_progress', {
                enrollment_id: refEnrollment(ctx, doc.enrollmentId),
                lecture_id: refLecture(ctx, doc.lectureId),
                course_id: refCourse(ctx, doc.courseId),
                completed: doc.completed === true,
                position_sec: num(doc.positionSec),
                video_started_at: tglAtauNull(doc.videoStartedAt),
                video_finished: doc.videoFinished === true,
                last_watched_at: tglAtauNull(doc.lastWatchedAt),
                completed_at: tglAtauNull(doc.completedAt),
                ...capWaktu(doc),
            }),
        ),
    ];
}
