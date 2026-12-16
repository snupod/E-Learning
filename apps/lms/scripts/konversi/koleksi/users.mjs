// users (Mongo) -> users (MariaDB). Kunci alamiah: email (unik).
// passwordHash lama disalin apa adanya: bcrypt $2b$ terverifikasi oleh
// laravel::hash::check framework 0.3 (lihat CATATAN/2026-12-16-konversi.md).
import { baris, capWaktu, enumAtau, potong, str, tglAtauNull, upsert } from '../lib.mjs';

export const KOLEKSI = 'users';
export const TABEL = 'users';

export function konversi(doc) {
    const email = str(doc.email).toLowerCase();
    if (!email) throw new Error('user tanpa email');
    return [
        baris(
            'users',
            upsert('users', {
                name: str(doc.name),
                email,
                password: str(doc.passwordHash),
                google_subject: kosongGoogle(doc.googleSubject),
                password_set: doc.passwordSet === true,
                role: enumAtau(doc.role, ['student', 'mentor', 'admin'], 'student'),
                bio: potong(doc.bio ?? '', 255),
                avatar_url: potong(doc.avatarUrl ?? '', 255),
                is_active: doc.isActive === undefined ? true : doc.isActive !== false,
                email_verified_at: tglAtauNull(doc.emailVerifiedAt),
                remember_token: null,
                ...capWaktu(doc),
            }),
        ),
    ];
}

function kosongGoogle(v) {
    return v === undefined || v === null || v === '' ? null : str(v);
}
