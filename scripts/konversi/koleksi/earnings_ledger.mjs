// earnings_ledger -> earnings_ledger. transactionId (id Mongo) -> payments
// lewat order_id. Kunci: transaction_id unik.
import { baris, capWaktu, num, refPaymentByTransaction, refUser, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'earnings_ledger';
export const TABEL = 'earnings_ledger';

export function konversi(doc, ctx) {
    return [
        baris(
            'earnings_ledger',
            upsert('earnings_ledger', {
                transaction_id: refPaymentByTransaction(ctx, doc.transactionId),
                mentor_id: refUser(ctx, doc.mentorId),
                gross: num(doc.gross),
                platform_fee_percent: num(doc.platformFeePercent),
                net: num(doc.net),
                settled_at: tglAtauNull(doc.settledAt),
                ...capWaktu(doc),
            }),
        ),
    ];
}
