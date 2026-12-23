/**
 * Tipe bersama semua halaman Inertia — SATU definisi di sini, diimpor
 * gelombang halaman. Harus sama persis dengan shared props di
 * `src/http/middleware/handle_inertia_requests.rs`.
 */

/** Pengguna terautentik sebagaimana dibagikan middleware (DTO aman). */
export interface AuthUser {
    /** id numerik tabel `users` (bukan Mongo string lama). */
    id: number;
    name: string;
    email: string;
    role: 'student' | 'mentor' | 'creator' | 'writer' | 'admin';
    /** Kosong di DB menjadi `null` di props. */
    avatarUrl: string | null;
}

/** Flash dari sesi (`success`/`error`), dibaca layout untuk banner. */
export interface FlashProps {
    success: string | null;
    error: string | null;
}

/** Shared props yang selalu dikirim middleware. */
export interface PageProps {
    name: string;
    auth: {
        user: AuthUser | null;
    };
    flash: FlashProps;
    /** Session `status` (mis. notice expired-page); null bila tak ada. */
    status: string | null;
    [key: string]: unknown;
}
