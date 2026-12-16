// quiz_attempts -> quiz_attempts. Tanpa kunci unik (attempt berulang sah):
// guard atas (enrollment, lecture, user, score, created_at).
import {
    baris,
    capWaktu,
    enumAtau,
    esc,
    json,
    mentah,
    num,
    refEnrollment,
    refLecture,
    refUserOpsional,
    sisipJaga,
    tgl,
    tglAtauNull,
} from '../lib.mjs';

export const KOLEKSI = 'quiz_attempts';
export const TABEL = 'quiz_attempts';

export function konversi(doc, ctx) {
    const enrollment = refEnrollment(ctx, doc.enrollmentId);
    const lecture = refLecture(ctx, doc.lectureId);
    const user = refUserOpsional(ctx, doc.userId);
    const dibuat = tgl(doc.createdAt);
    const guard = [
        `enrollment_id=${esc(enrollment)}`,
        `lecture_id=${esc(lecture)}`,
        `user_id=${esc(user)}`,
        `score=${num(doc.score)}`,
    ];
    if (dibuat) guard.push(`created_at='${dibuat}'`);
    return [
        baris(
            'quiz_attempts',
            sisipJaga(
                'quiz_attempts',
                {
                    enrollment_id: enrollment,
                    lecture_id: lecture,
                    user_id: user,
                    answers: json(doc.answers ?? []),
                    essay_answers: json(doc.essayAnswers ?? []),
                    score: num(doc.score),
                    passed: doc.passed === true,
                    status: enumAtau(doc.status, ['auto', 'pending', 'graded'], 'auto'),
                    feedback: doc.feedback ? String(doc.feedback) : null,
                    graded_by: refUserOpsional(ctx, doc.gradedBy),
                    graded_at: tglAtauNull(doc.gradedAt),
                    ...capWaktu(doc),
                },
                guard.join(' AND '),
            ),
        ),
    ];
}
void mentah;
