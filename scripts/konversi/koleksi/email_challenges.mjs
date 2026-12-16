// SENGAJA DILEWATI: email_challenges bersifat sementara (sesi verifikasi
// 30 menit, TTL index expiresAt). Pendaftaran tertunda yang belum selesai
// harus mendaftar ulang. Hash kode lama memakai rahasia JWT lama atas
// `challengeId:code`; framework baru memakai format challenge sendiri.
// Lihat CATATAN/2026-12-16-konversi.md.
export const KOLEKSI = 'email_challenges';
export const TABEL = 'email_challenges';
export const LEWATI = 'transient TTL; pendaftaran tertunda kedaluwarsa harus diulang pengguna';
export function konversi() {
    return [];
}
