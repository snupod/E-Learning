// ai_usage_daily -> ai_usage_daily. Kunci: (user_id, date) unik.
// date string 'YYYY-MM-DD' -> kolom DATE. costUsed float -> cost_used_micro.
import { baris, Lewati, mentah, num, refUser, str, upsert } from '../lib.mjs';

export const KOLEKSI = 'ai_usage_daily';
export const TABEL = 'ai_usage_daily';

export function konversi(doc, ctx) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str(doc.date))) {
        throw new Lewati(`ai_usage_daily.date tak valid: '${doc.date}'`);
    }
    const dibuat = doc.createdAt
        ? mentah(`'${new Date(doc.createdAt).toISOString().slice(0, 19).replace('T', ' ')}'`)
        : mentah('NULL');
    return [
        baris(
            'ai_usage_daily',
            upsert('ai_usage_daily', {
                user_id: refUser(ctx, doc.userId),
                date: mentah(`'${str(doc.date)}'`),
                user_messages: num(doc.userMessages),
                tokens_used: num(doc.tokensUsed),
                input_tokens: num(doc.inputTokens),
                output_tokens: num(doc.outputTokens),
                cache_tokens: num(doc.cacheTokens),
                cost_used_micro: Math.round(num(doc.costUsed) * 1_000_000),
                created_at: dibuat,
            }),
        ),
    ];
}
