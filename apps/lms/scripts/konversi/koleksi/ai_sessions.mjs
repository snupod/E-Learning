// ai_sessions -> ai_sessions + ai_messages dari messages[] tertanam.
// Tanpa kunci unik: guard (user, tool, title, created_at) untuk sesi;
// pesan: guard (session, role, text, created_at).
import {
    baris,
    capWaktu,
    enumAtau,
    esc,
    idStr,
    json,
    mentah,
    refUser,
    sisipJaga,
    str,
    tgl,
    tglAtauNull,
} from '../lib.mjs';

export const KOLEKSI = 'ai_sessions';
export const TABEL = 'ai_sessions';

export function konversi(doc, ctx) {
    const user = refUser(ctx, doc.userId);
    const dibuat = tgl(doc.createdAt);
    const guard = [`user_id=${esc(user)}`, `tool=${esc(str(doc.tool))}`, `title=${esc(str(doc.title))}`];
    if (dibuat) guard.push(`created_at='${dibuat}'`);
    const out = [
        baris(
            'ai_sessions',
            sisipJaga(
                'ai_sessions',
                {
                    user_id: user,
                    tool: enumAtau(doc.tool, ['documents', 'medical']),
                    title: str(doc.title, 'Percakapan baru'),
                    ...capWaktu(doc),
                },
                guard.join(' AND '),
            ),
        ),
    ];

    const sessionRef = mentah(
        `(SELECT id FROM \`ai_sessions\` WHERE user_id=${esc(user)} AND tool=${esc(str(doc.tool))} AND title=${esc(str(doc.title))} LIMIT 1)`,
    );
    for (const m of doc.messages ?? []) {
        const mGuard = [`session_id=${esc(sessionRef)}`, `role=${esc(str(m.role))}`, `text=${esc(str(m.text))}`];
        const mDibuat = tgl(m.createdAt);
        if (mDibuat) mGuard.push(`created_at='${mDibuat}'`);
        out.push(
            baris(
                'ai_messages',
                sisipJaga(
                    'ai_messages',
                    {
                        session_id: sessionRef,
                        role: enumAtau(m.role, ['user', 'assistant']),
                        text: str(m.text),
                        attachments: m.attachments ? json(m.attachments) : null,
                        created_at: tglAtauNull(m.createdAt),
                        updated_at: tglAtauNull(m.createdAt),
                    },
                    mGuard.join(' AND '),
                ),
            ),
        );
    }
    void idStr;
    return out;
}
