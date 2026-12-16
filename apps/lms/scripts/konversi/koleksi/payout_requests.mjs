// payout_requests -> payouts. Tanpa kunci unik: guard atas
// (mentor_id, amount, bank_info, created_at). processedBy '' -> NULL.
import {
    baris,
    capWaktu,
    enumAtau,
    esc,
    num,
    refUser,
    refUserOpsional,
    sisipJaga,
    str,
    tgl,
    tglAtauNull,
} from '../lib.mjs';

export const KOLEKSI = 'payout_requests';
export const TABEL = 'payouts';

export function konversi(doc, ctx) {
    const mentor = refUser(ctx, doc.mentorId);
    const dibuat = tgl(doc.createdAt);
    const guard = [`mentor_id=${esc(mentor)}`, `amount=${num(doc.amount)}`, `bank_info=${esc(str(doc.bankInfo))}`];
    if (dibuat) guard.push(`created_at='${dibuat}'`);
    return [
        baris(
            'payouts',
            sisipJaga(
                'payouts',
                {
                    mentor_id: mentor,
                    amount: num(doc.amount),
                    status: enumAtau(doc.status, ['pending', 'paid', 'rejected'], 'pending'),
                    bank_info: str(doc.bankInfo),
                    admin_note: str(doc.adminNote ?? ''),
                    processed_by: refUserOpsional(ctx, doc.processedBy),
                    processed_at: tglAtauNull(doc.processedAt),
                    ...capWaktu(doc),
                },
                guard.join(' AND '),
            ),
        ),
    ];
}
