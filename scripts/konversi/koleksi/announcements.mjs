// announcements -> announcements. Tanpa kunci unik: guard atas
// (course_id, author_id, title, body, created_at).
import { baris, capWaktu, esc, refCourse, refUser, sisipJaga, str, tgl } from '../lib.mjs';

export const KOLEKSI = 'announcements';
export const TABEL = 'announcements';

export function konversi(doc, ctx) {
    const course = refCourse(ctx, doc.courseId);
    const author = refUser(ctx, doc.authorId);
    const dibuat = tgl(doc.createdAt);
    const guard = [
        `course_id=${esc(course)}`,
        `author_id=${esc(author)}`,
        `title=${esc(str(doc.title))}`,
        `body=${esc(str(doc.body))}`,
    ];
    if (dibuat) guard.push(`created_at='${dibuat}'`);
    return [
        baris(
            'announcements',
            sisipJaga(
                'announcements',
                {
                    title: str(doc.title),
                    body: str(doc.body),
                    course_id: course,
                    author_id: author,
                    ...capWaktu(doc),
                },
                guard.join(' AND '),
            ),
        ),
    ];
}
