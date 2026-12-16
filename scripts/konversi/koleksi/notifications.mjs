// notifications -> notifications. type lama teks bebas -> ENUM 7 nilai baru;
// nilai di luar daftar dipetakan ke 'system' (baris tidak hilang, dicatat).
// ref.courseId (id Mongo) diganti slug kursus (kunci alamiah) di JSON ref.
import { baris, capWaktu, esc, idStr, json, refCourse, refUser, sisipJaga, str, tgl, tglAtauNull } from '../lib.mjs';

export const KOLEKSI = 'notifications';
export const TABEL = 'notifications';

const TIPE_IZIN = [
    'course_welcome',
    'course_congrats',
    'announcement',
    'discussion_question',
    'discussion_reply',
    'review_reply',
    'system',
];

export function konversi(doc, ctx) {
    const user = refUser(ctx, doc.userId);
    let tipe = str(doc.type);
    if (!TIPE_IZIN.includes(tipe)) {
        ctx.peringatan.push(`notifications.type '${tipe}' -> 'system'`);
        tipe = 'system';
    }
    let ref = doc.ref ?? null;
    if (ref && ref.courseId) {
        const slug = ctx.slugByCourseId.get(idStr(ref.courseId));
        ref = { ...ref, courseId: slug ?? String(ref.courseId) };
    }
    const dibuat = tgl(doc.createdAt);
    const guard = [`user_id=${esc(user)}`, `type=${esc(tipe)}`, `title=${esc(str(doc.title))}`];
    if (dibuat) guard.push(`created_at='${dibuat}'`);
    void refCourse;
    return [
        baris(
            'notifications',
            sisipJaga(
                'notifications',
                {
                    type: tipe,
                    title: str(doc.title),
                    body: str(doc.body ?? ''),
                    ref: ref ? json(ref) : null,
                    read_at: tglAtauNull(doc.readAt),
                    user_id: user,
                    ...capWaktu(doc),
                },
                guard.join(' AND '),
            ),
        ),
    ];
}
