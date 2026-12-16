// subsections -> sub_sections. Guard NOT EXISTS atas
// (course_id, section_id, order, title).
import { baris, capWaktu, esc, num, refCourse, refSection, sisipJaga, str } from '../lib.mjs';

export const KOLEKSI = 'subsections';
export const TABEL = 'sub_sections';

export function konversi(doc, ctx) {
    const course = refCourse(ctx, doc.courseId);
    const section = refSection(ctx, doc.sectionId);
    return [
        baris(
            'sub_sections',
            sisipJaga(
                'sub_sections',
                {
                    title: str(doc.title),
                    order: num(doc.order),
                    course_id: course,
                    section_id: section,
                    ...capWaktu(doc),
                },
                `course_id=${esc(course)} AND section_id=${esc(section)} AND \`order\`=${num(doc.order)} AND title=${esc(str(doc.title))}`,
            ),
        ),
    ];
}
