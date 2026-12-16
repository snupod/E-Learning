// discussion_threads -> discussions + discussion_replies (replies tertanam).
// Tanpa kunci unik: guard (course, lecture, user, body, created_at).
// parentReplyId lama dirujuk hanya bila cocok dengan _id balasan lain di thread
// yang sama; selain itu NULL (risiko tercatat di CATATAN konversi).
import {
    baris,
    capWaktu,
    esc,
    idStr,
    kosong,
    mentah,
    refCourse,
    refLectureOpsional,
    refUser,
    sisipJaga,
    str,
    tgl,
    tglAtauNull,
} from '../lib.mjs';

export const KOLEKSI = 'discussion_threads';
export const TABEL = 'discussions';

const threadRef = (ctx, doc) =>
    mentah(
        `(SELECT id FROM \`discussions\` WHERE course_id=${esc(refCourse(ctx, doc.courseId))} ` +
            `AND user_id=${esc(refUser(ctx, doc.userId))} AND body=${esc(str(doc.body))} LIMIT 1)`,
    );

export function konversi(doc, ctx) {
    const course = refCourse(ctx, doc.courseId);
    const user = refUser(ctx, doc.userId);
    const dibuat = tgl(doc.createdAt);
    const guard = [`course_id=${esc(course)}`, `user_id=${esc(user)}`, `body=${esc(str(doc.body))}`];
    if (dibuat) guard.push(`created_at='${dibuat}'`);
    const out = [
        baris(
            'discussions',
            sisipJaga(
                'discussions',
                {
                    body: str(doc.body),
                    course_id: course,
                    lecture_id: refLectureOpsional(ctx, doc.lectureId),
                    user_id: user,
                    ...capWaktu(doc),
                },
                guard.join(' AND '),
            ),
        ),
    ];

    const replies = doc.replies ?? [];
    const byId = new Map(replies.map((r) => [idStr(r._id), r]));
    const thread = threadRef(ctx, doc);
    for (const r of replies) {
        let parent = mentah('NULL');
        const p = r.parentReplyId ? byId.get(idStr(r.parentReplyId)) : null;
        if (p) {
            parent = mentah(
                `(SELECT id FROM \`discussion_replies\` WHERE thread_id=${esc(thread)} AND body=${esc(str(p.body))} LIMIT 1)`,
            );
        }
        const rGuard = [
            `thread_id=${esc(thread)}`,
            `user_id=${esc(refUser(ctx, r.userId))}`,
            `body=${esc(str(r.body))}`,
        ];
        const rDibuat = tgl(r.createdAt);
        if (rDibuat) rGuard.push(`created_at='${rDibuat}'`);
        out.push(
            baris(
                'discussion_replies',
                sisipJaga(
                    'discussion_replies',
                    {
                        body: str(r.body),
                        thread_id: thread,
                        user_id: refUser(ctx, r.userId),
                        parent_reply_id: parent,
                        created_at: tglAtauNull(r.createdAt),
                        updated_at: tglAtauNull(r.createdAt),
                    },
                    rGuard.join(' AND '),
                ),
            ),
        );
    }
    void kosong;
    return out;
}
