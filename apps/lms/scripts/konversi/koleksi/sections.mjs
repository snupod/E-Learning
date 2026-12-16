// sections -> sections. Tanpa kunci unik: guard NOT EXISTS atas
// (course_id, order, title).
import { baris, capWaktu, esc, num, refCourse, sisipJaga, str } from '../lib.mjs';

export const KOLEKSI = 'sections';
export const TABEL = 'sections';

export function konversi(doc, ctx) {
    const course = refCourse(ctx, doc.courseId);
    return [
        baris(
            'sections',
            sisipJaga(
                'sections',
                {
                    title: str(doc.title),
                    order: num(doc.order),
                    course_id: course,
                    ...capWaktu(doc),
                },
                `course_id=${esc(course)} AND \`order\`=${num(doc.order)} AND title=${esc(str(doc.title))}`,
            ),
        ),
    ];
}
