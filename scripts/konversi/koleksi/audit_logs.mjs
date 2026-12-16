// audit_logs -> audit_logs. Sentinel lama '' -> NULL (PERUBAHAN paritas).
// actor_id tanpa FK di skema baru; tetap dipetakan lewat email bila dikenal.
// Tanpa kunci unik: guard (created_at, action, target_type, target_id, actor_role).
import { baris, esc, idStr, json, kosong, refUserOpsional, sisipJaga, str, tgl, tglAtauNull } from '../lib.mjs';

export const KOLEKSI = 'audit_logs';
export const TABEL = 'audit_logs';

export function konversi(doc, ctx) {
    const dibuat = tgl(doc.createdAt);
    const targetType = kosong(doc.targetType) ? null : str(doc.targetType);
    const targetId = kosong(doc.targetId) ? null : str(doc.targetId);
    const guardParts = [
        `action=${esc(str(doc.action))}`,
        `actor_role=${esc(str(doc.actorRole ?? ''))}`,
        targetType ? `target_type=${esc(targetType)}` : 'target_type IS NULL',
        targetId ? `target_id=${esc(targetId)}` : 'target_id IS NULL',
    ];
    if (dibuat) guardParts.push(`created_at='${dibuat}'`);
    return [
        baris(
            'audit_logs',
            sisipJaga(
                'audit_logs',
                {
                    actor_id: refUserOpsional(ctx, idStr(doc.actorId)),
                    actor_role: str(doc.actorRole ?? ''),
                    action: str(doc.action),
                    target_type: targetType,
                    target_id: targetId,
                    meta: json(doc.meta ?? {}),
                    created_at: tglAtauNull(doc.createdAt),
                },
                guardParts.join(' AND '),
            ),
        ),
    ];
}
