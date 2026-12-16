// coupons -> coupons (kunci: code unik) + coupon_courses dari courseIds[].
import { baris, capWaktu, enumAtau, esc, mentah, num, refCourse, refUser, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'coupons';
export const TABEL = 'coupons';

export function konversi(doc, ctx) {
    const out = [
        baris(
            'coupons',
            upsert('coupons', {
                code: str(doc.code).toUpperCase(),
                discount_type: enumAtau(doc.discountType, ['percent', 'fixed']),
                discount_value: num(doc.discountValue),
                max_uses: num(doc.maxUses),
                used_count: num(doc.usedCount),
                valid_until: tglAtauNull(doc.validUntil),
                is_active: doc.isActive === undefined ? true : doc.isActive !== false,
                mentor_id: refUser(ctx, doc.mentorId),
                ...capWaktu(doc),
            }),
        ),
    ];
    const couponRef = mentah(`(SELECT id FROM \`coupons\` WHERE \`code\`=${esc(str(doc.code).toUpperCase())})`);
    for (const courseId of doc.courseIds ?? []) {
        const course = refCourse(ctx, courseId);
        out.push(
            baris(
                'coupon_courses',
                upsert('coupon_courses', { coupon_id: couponRef, course_id: course }, ['coupon_id', 'course_id']),
            ),
        );
    }
    return out;
}
