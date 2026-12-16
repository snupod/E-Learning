// ai_orders -> ai_orders. Kunci alamiah: orderId (unik, berawalan 'ai-').
import { baris, capWaktu, enumAtau, json, kosong, num, refUser, str, tglAtauNull, upsert, Lewati } from '../lib.mjs';

export const KOLEKSI = 'ai_orders';
export const TABEL = 'ai_orders';

export function konversi(doc, ctx) {
    let kind = doc.productKind;
    if (kosong(kind)) {
        kind = str(doc.productId).startsWith('pro') ? 'subscription' : 'topup';
    }
    kind = enumAtau(kind, ['subscription', 'topup']);
    if (kosong(doc.productLabel) && kosong(doc.productId)) {
        throw new Lewati('ai_order tanpa productId/productLabel');
    }
    return [
        baris(
            'ai_orders',
            upsert('ai_orders', {
                user_id: refUser(ctx, doc.userId),
                product_id: str(doc.productId),
                product_label: str(doc.productLabel ?? ''),
                product_kind: kind,
                product_amount: num(doc.productAmount),
                order_id: str(doc.orderId),
                gross_amount: num(doc.grossAmount),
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
                ...capWaktu(doc),
            }),
        ),
    ];
}
