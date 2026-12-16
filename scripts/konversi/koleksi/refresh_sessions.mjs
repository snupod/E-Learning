// SENGAJA DILEWATI: refresh_sessions tidak dibuat ulang di skema baru —
// diganti sesi framework (+remember cookie), PERUBAHAN paritas/skema.
// Konsekuensi: semua pengguna login ulang setelah switch (diharapkan).
export const KOLEKSI = 'refresh_sessions';
export const TABEL = 'refresh_sessions';
export const LEWATI = 'diganti sesi framework; tabel tidak ada di skema baru (PERUBAHAN paritas)';
export function konversi() {
    return [];
}
