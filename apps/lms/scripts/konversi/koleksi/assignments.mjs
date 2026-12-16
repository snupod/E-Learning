// assignments -> assignments (+ assignment_questions dari questions[] tertanam).
// assignments tanpa kunci unik: guard (course, mentor, title, order).
// assignment_questions: guard (assignment, order, prompt).
import {
    baris,
    capWaktu,
    enumAtau,
    esc,
    json,
    kosong,
    mentah,
    num,
    refAssignment,
    refCourse,
    refSection,
    refSubSectionOpsional,
    refUser,
    sisipJaga,
    str,
    tglAtauNull,
    upsert,
} from '../lib.mjs';

export const KOLEKSI = 'assignments';
export const TABEL = 'assignments';

export function konversi(doc, ctx) {
    const course = refCourse(ctx, doc.courseId);
    const mentor = refUser(ctx, doc.mentorId);
    const section = kosong(doc.sectionId) ? mentah('NULL') : refSection(ctx, doc.sectionId);
    const out = [
        baris(
            'assignments',
            sisipJaga(
                'assignments',
                {
                    course_id: course,
                    mentor_id: mentor,
                    sub_section_id: refSubSectionOpsional(ctx, doc.subSectionId),
                    section_id: section,
                    order: num(doc.order),
                    title: str(doc.title),
                    instructions: str(doc.instructions),
                    type: enumAtau(doc.type, ['essay', 'mcq'], 'essay'),
                    is_preview: doc.isPreview === true,
                    due_at: tglAtauNull(doc.dueAt),
                    max_score: num(doc.maxScore, 100),
                    pass_score: num(doc.passScore, 70),
                    max_attempts: num(doc.maxAttempts, 3),
                    show_answers: doc.showAnswers === true,
                    ...capWaktu(doc),
                },
                `course_id=${esc(course)} AND mentor_id=${esc(mentor)} AND title=${esc(str(doc.title))} AND \`order\`=${num(doc.order)}`,
            ),
        ),
    ];

    const assignmentRef = refAssignment(ctx, doc._id);
    (doc.questions ?? []).forEach((q, i) => {
        out.push(
            baris(
                'assignment_questions',
                sisipJaga(
                    'assignment_questions',
                    {
                        assignment_id: assignmentRef,
                        prompt: str(q.prompt),
                        options: q.options ? json(q.options) : null,
                        correct_index: q.correctIndex == null ? mentah('NULL') : num(q.correctIndex),
                        is_multi: q.multi === true,
                        correct_indexes: q.correctIndexes ? json(q.correctIndexes) : null,
                        order: i,
                    },
                    `assignment_id=${esc(assignmentRef)} AND \`order\`=${i} AND prompt=${esc(str(q.prompt))}`,
                ),
            ),
        );
    });
    void upsert;
    return out;
}
