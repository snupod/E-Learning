// certificates -> certificates. Kunci alamiah: code (unik).
// pdfKey '' -> NULL (PERUBAHAN: NULL selama processing di skema baru).
import { baris, capWaktu, enumAtau, json, num, refCourse, refUser, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'certificates';
export const TABEL = 'certificates';

export function konversi(doc, ctx) {
    return [
        baris(
            'certificates',
            upsert('certificates', {
                code: str(doc.code).toUpperCase(),
                user_id: refUser(ctx, doc.userId),
                course_id: refCourse(ctx, doc.courseId),
                mentor_id: refUser(ctx, doc.mentorId),
                pdf_key: doc.pdfKey ? str(doc.pdfKey) : null,
                issued_at: tglAtauNull(doc.issuedAt),
                platform: str(doc.platform, 'lms'),
                status: enumAtau(doc.status, ['processing', 'ready'], 'ready'),
                meta: doc.meta ? json(doc.meta) : null,
                lease_until: tglAtauNull(doc.leaseUntil),
                attempts: num(doc.attempts),
                ...capWaktu(doc),
            }),
        ),
    ];
}
