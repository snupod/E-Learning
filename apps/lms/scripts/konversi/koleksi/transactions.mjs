// transactions -> payments. Kunci alamiah: orderId (unik).
import { baris, capWaktu, enumAtau, json, kosong, num, refCourse, refUser, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'transactions';
export const TABEL = 'payments';

export function konversi(doc, ctx) {
    return [
        baris(
            'payments',
            upsert('payments', {
                user_id: refUser(ctx, doc.userId),
                course_id: refCourse(ctx, doc.courseId),
                mentor_id: refUser(ctx, doc.mentorId),
                order_id: str(doc.orderId),
                gross_amount: num(doc.grossAmount),
                coupon_code: kosong(doc.couponCode) ? null : str(doc.couponCode).toUpperCase(),
                discount_amount: num(doc.discountAmount),
                status: enumAtau(
                    doc.status,
                    ['pending', 'settlement', 'expire', 'cancel', 'deny', 'refund'],
                    'pending',
                ),
                snap_token: str(doc.snapToken ?? ''),
                redirect_url: str(doc.redirectUrl ?? ''),
                payment_type: str(doc.paymentType ?? ''),
                webhook_payload: doc.webhookPayload ? json(doc.webhookPayload) : null,
                settled_at: tglAtauNull(doc.settledAt),
                fulfillment_pending: doc.fulfillmentPending === true,
                fulfillment_lease: kosong(doc.fulfillmentLease) ? null : str(doc.fulfillmentLease),
                fulfillment_lease_until: tglAtauNull(doc.fulfillmentLeaseUntil),
                last_synced_at: tglAtauNull(doc.lastSyncedAt),
                ...capWaktu(doc),
            }),
        ),
    ];
}
