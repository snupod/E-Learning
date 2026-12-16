// SENGAJA DILEWATI: auth_otps bersifat sementara (TTL 10 menit, expiresAt).
// Hash kode lama = SHA-256 polos; framework baru memakai HMAC-SHA256 berkunci
// APP_KEY — hash lama tidak akan pernah terverifikasi. Migrasi = nol nilai.
// Lihat CATATAN/2026-12-16-konversi.md.
export const KOLEKSI = 'auth_otps';
export const TABEL = 'auth_otps';
export const LEWATI =
    'transient TTL + algoritma hash kode lama (SHA-256 polos) tak kompatibel dengan HMAC framework baru';
export function konversi() {
    return [];
}
