// ai_credit_ledger -> ai_credit_ledger. delta float (IDR) -> delta_micro
// i64 (x1_000_000, PERUBAHAN paritas). reason 'refund-race' resmi di enum baru.
// Tanpa kunci unik: guard atas (user, delta_micro, reason, order_id, created_at).
import { baris, capWaktu, enumAtau, esc, num, refUser, sisipJaga, str, tgl } from '../lib.mjs';

export const KOLEKSI = 'ai_credit_ledger';
export const TABEL = 'ai_credit_ledger';

export function konversi(doc, ctx) {
    const user = refUser(ctx, doc.userId);
    const micro = Math.round(num(doc.delta) * 1_000_000);
    const reason = enumAtau(doc.reason, ['purchase', 'consume', 'adjust', 'refund-race']);
    const orderId = str(doc.orderId ?? '');
    const dibuat = tgl(doc.createdAt);
    const guard = [`user_id=${esc(user)}`, `delta_micro=${micro}`, `reason=${esc(reason)}`, `order_id=${esc(orderId)}`];
    if (dibuat) guard.push(`created_at='${dibuat}'`);
    return [
        baris(
            'ai_credit_ledger',
            sisipJaga(
                'ai_credit_ledger',
                {
                    user_id: user,
                    delta_micro: micro,
                    reason,
                    order_id: orderId,
                    note: str(doc.note ?? ''),
                    ...capWaktu(doc),
                },
                guard.join(' AND '),
            ),
        ),
    ];
}
