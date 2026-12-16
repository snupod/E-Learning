// ai_subscriptions -> ai_subscriptions. Kunci: userId unik di Mongo & MariaDB.
import { baris, capWaktu, enumAtau, json, refUser, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'ai_subscriptions';
export const TABEL = 'ai_subscriptions';

export function konversi(doc, ctx) {
    return [
        baris(
            'ai_subscriptions',
            upsert('ai_subscriptions', {
                user_id: refUser(ctx, doc.userId),
                plan: enumAtau(doc.plan, ['pro'], 'pro'),
                status: enumAtau(doc.status, ['active', 'expired'], 'active'),
                started_at: tglAtauNull(doc.startedAt),
                expires_at: tglAtauNull(doc.expiresAt),
                last_order_id: str(doc.lastOrderId ?? ''),
                applied_order_ids: json(doc.appliedOrderIds ?? []),
                ...capWaktu(doc),
            }),
        ),
    ];
}
