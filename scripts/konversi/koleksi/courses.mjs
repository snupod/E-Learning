// courses -> courses. Kunci alamiah: slug (unik).
// certificateTemplate tertanam -> kolom cert_* (PERUBAHAN paritas/skema).
import {
    baris,
    capWaktu,
    enumAtau,
    json,
    kosong,
    mentah,
    num,
    refCategoryOpsional,
    refUser,
    str,
    atauNull,
    upsert,
} from '../lib.mjs';

export const KOLEKSI = 'courses';
export const TABEL = 'courses';

export function konversi(doc, ctx) {
    const ct = doc.certificateTemplate ?? null;
    return [
        baris(
            'courses',
            upsert('courses', {
                title: str(doc.title),
                slug: str(doc.slug),
                summary: str(doc.summary),
                description: str(doc.description),
                mentor_id: refUser(ctx, doc.mentorId),
                category_id: refCategoryOpsional(ctx, doc.categoryId),
                price: num(doc.price),
                difficulty: enumAtau(doc.difficulty, ['beginner', 'intermediate', 'advanced'], 'beginner'),
                language: enumAtau(doc.language, ['id', 'en'], 'id'),
                currency: str(doc.currency, 'IDR'),
                thumbnail_key: str(doc.thumbnailKey ?? ''),
                promo_video_key: str(doc.promoVideoKey ?? ''),
                status: enumAtau(doc.status, ['draft', 'pending_review', 'published', 'rejected', 'archived'], 'draft'),
                status_before_archived: kosong(doc.statusBeforeArchived)
                    ? null
                    : enumAtau(doc.statusBeforeArchived, ['draft', 'pending_review', 'published', 'rejected']),
                rejection_note: kosong(doc.rejectionNote) ? null : str(doc.rejectionNote),
                learnings: json(doc.learnings ?? []),
                requirements: json(doc.requirements ?? []),
                featured: doc.featured === true,
                students_count: num(doc.studentsCount),
                rating_count: num(doc.ratingCount),
                rating_avg: num(doc.ratingAvg),
                cert_image_key: ct ? str(ct.imageKey ?? '') : null,
                cert_name_x: ct?.namePos ? num(ct.namePos.x) : mentah('NULL'),
                cert_name_y: ct?.namePos ? num(ct.namePos.y) : mentah('NULL'),
                cert_code_x: ct?.codePos ? num(ct.codePos.x) : mentah('NULL'),
                cert_code_y: ct?.codePos ? num(ct.codePos.y) : mentah('NULL'),
                cert_name_font_size: ct?.nameFontSize == null ? mentah('NULL') : num(ct.nameFontSize),
                cert_code_font_size: ct?.codeFontSize == null ? mentah('NULL') : num(ct.codeFontSize),
                welcome_message: str(doc.welcomeMessage ?? ''),
                congrats_message: str(doc.congratsMessage ?? ''),
                ...capWaktu(doc),
            }),
        ),
    ];
}
void atauNull;
