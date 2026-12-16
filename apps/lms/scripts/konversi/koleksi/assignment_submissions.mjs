// assignment_submissions -> assignment_submissions.
// Kunci: (assignment_id, student_id) unik. fileKey/fileName '' -> NULL.
import {
    baris,
    capWaktu,
    enumAtau,
    json,
    num,
    refAssignment,
    refCourse,
    refUser,
    refUserOpsional,
    str,
    tglAtauNull,
    upsert,
} from '../lib.mjs';

export const KOLEKSI = 'assignment_submissions';
export const TABEL = 'assignment_submissions';

export function konversi(doc, ctx) {
    return [
        baris(
            'assignment_submissions',
            upsert('assignment_submissions', {
                assignment_id: refAssignment(ctx, doc.assignmentId),
                course_id: refCourse(ctx, doc.courseId),
                student_id: refUser(ctx, doc.studentId),
                text: str(doc.text ?? ''),
                file_key: doc.fileKey ? str(doc.fileKey) : null,
                file_name: doc.fileName ? str(doc.fileName) : null,
                answers: json(doc.answers ?? []),
                status: enumAtau(doc.status, ['submitted', 'graded'], 'submitted'),
                score: doc.score == null ? null : num(doc.score),
                attempts_used: num(doc.attemptsUsed),
                passed: doc.passed === true,
                correct_count: num(doc.correctCount),
                total_questions: num(doc.totalQuestions),
                feedback: str(doc.feedback ?? ''),
                graded_by: refUserOpsional(ctx, doc.gradedBy),
                graded_at: tglAtauNull(doc.gradedAt),
                ...capWaktu(doc),
            }),
        ),
    ];
}
