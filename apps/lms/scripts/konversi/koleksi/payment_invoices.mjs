// payment_invoices -> invoices. Kunci: order_id & number unik, order_id utama.
// email_retry_at lama default epoch (new Date(0)) dipertahankan apa adanya.
import { baris, capWaktu, idStr, num, refUserOpsional, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'payment_invoices';
export const TABEL = 'invoices';

export function konversi(doc, ctx) {
    return [
        baris(
            'invoices',
            upsert('invoices', {
                order_id: str(doc.orderId),
                number: str(doc.number),
                user_id: refUserOpsional(ctx, idStr(doc.userId)),
                buyer_name: str(doc.buyerName),
                buyer_email: str(doc.buyerEmail),
                item_title: str(doc.itemTitle),
                amount: num(doc.amount),
                discount_amount: num(doc.discountAmount),
                payment_type: str(doc.paymentType ?? ''),
                paid_at: tglAtauNull(doc.paidAt),
                mock: doc.mock === true,
                emailed_at: tglAtauNull(doc.emailedAt),
                email_retry_at: tglAtauNull(doc.emailRetryAt ?? new Date(0)),
                email_lease: doc.emailLease ? str(doc.emailLease) : null,
                ...capWaktu(doc),
            }),
        ),
    ];
}
