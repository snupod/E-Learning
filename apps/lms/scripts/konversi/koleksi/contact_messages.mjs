// contact_messages -> contact_messages. Tanpa kunci unik: guard atas
// (email, topic, message, created_at). Bila createdAt tak ada, rerun bisa dobel.
import { baris, capWaktu, esc, sisipJaga, str, tgl } from '../lib.mjs';

export const KOLEKSI = 'contact_messages';
export const TABEL = 'contact_messages';

export function konversi(doc) {
    const email = str(doc.email).toLowerCase();
    const dibuat = tgl(doc.createdAt);
    const guard = dibuat
        ? `email=${esc(email)} AND topic=${esc(str(doc.topic))} AND message=${esc(str(doc.message))} AND created_at='${dibuat}'`
        : `email=${esc(email)} AND topic=${esc(str(doc.topic))} AND message=${esc(str(doc.message))}`;
    return [
        baris(
            'contact_messages',
            sisipJaga(
                'contact_messages',
                {
                    name: str(doc.name),
                    email,
                    organization: str(doc.organization ?? ''),
                    topic: str(doc.topic),
                    message: str(doc.message),
                    handled: doc.handled === true,
                    ...capWaktu(doc),
                },
                guard,
            ),
        ),
    ];
}
