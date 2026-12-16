// lectures -> lectures (+ quizzes + quiz_questions dari quiz tertanam).
// lectures tanpa kunci unik: guard NOT EXISTS (course, section, order, title).
// quizzes.lecture_id unik -> upsert. quiz_questions: guard (quiz, order, prompt).
import {
    baris,
    capWaktu,
    enumAtau,
    esc,
    json,
    kosong,
    mentah,
    num,
    refCourse,
    refLecture,
    refSection,
    refSubSectionOpsional,
    sisipJaga,
    str,
    upsert,
} from '../lib.mjs';

export const KOLEKSI = 'lectures';
export const TABEL = 'lectures';

export function konversi(doc, ctx) {
    const course = refCourse(ctx, doc.courseId);
    const section = refSection(ctx, doc.sectionId);
    const out = [
        baris(
            'lectures',
            sisipJaga(
                'lectures',
                {
                    title: str(doc.title),
                    type: enumAtau(doc.type, ['video', 'article', 'quiz', 'file', 'discussion']),
                    content_body: kosong(doc.contentBody) ? null : str(doc.contentBody),
                    video_key: str(doc.videoKey ?? ''),
                    material_key: str(doc.materialKey ?? ''),
                    material_name: kosong(doc.materialName) ? null : str(doc.materialName),
                    material_downloadable: doc.materialDownloadable === true,
                    duration_sec: num(doc.durationSec),
                    is_preview: doc.isPreview === true,
                    order: num(doc.order),
                    course_id: course,
                    section_id: section,
                    sub_section_id: refSubSectionOpsional(ctx, doc.subSectionId),
                    ...capWaktu(doc),
                },
                `course_id=${esc(course)} AND section_id=${esc(section)} AND \`order\`=${num(doc.order)} AND title=${esc(str(doc.title))}`,
            ),
        ),
    ];

    if (doc.quiz && Array.isArray(doc.quiz.questions)) {
        const lecture = refLecture(ctx, doc._id);
        out.push(
            baris(
                'quizzes',
                upsert('quizzes', {
                    pass_score: num(doc.quiz.passScore),
                    max_attempts: num(doc.quiz.maxAttempts),
                    show_answers: doc.quiz.showAnswers === true,
                    lecture_id: lecture,
                    ...capWaktu({}),
                }),
            ),
        );
        const quizRef = mentah(`(SELECT id FROM \`quizzes\` WHERE lecture_id=${esc(lecture)})`);
        doc.quiz.questions.forEach((q, i) => {
            out.push(
                baris(
                    'quiz_questions',
                    sisipJaga(
                        'quiz_questions',
                        {
                            prompt: str(q.prompt),
                            question_type: enumAtau(q.type, ['mcq', 'essay'], 'mcq'),
                            options: q.options ? json(q.options) : null,
                            answer_index: q.answerIndex == null ? mentah('NULL') : num(q.answerIndex),
                            order: i,
                            quiz_id: quizRef,
                        },
                        `quiz_id=${esc(quizRef)} AND \`order\`=${i} AND prompt=${esc(str(q.prompt))}`,
                    ),
                ),
            );
        });
    }
    return out;
}
