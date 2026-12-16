// SENGAJA DILEWATI: sso_tokens berumur 60 detik & sekali pakai (TTL index).
// Token yang masih hidup saat migrasi dianggap kedaluwarsa; klien SSO meminta
// token baru. Lihat CATATAN/2026-12-16-konversi.md.
export const KOLEKSI = 'sso_tokens';
export const TABEL = 'sso_tokens';
export const LEWATI = 'transient TTL 60 detik sekali pakai; token lama dianggap kedaluwarsa';
export function konversi() {
    return [];
}
