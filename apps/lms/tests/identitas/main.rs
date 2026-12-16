//! Test proses modul identitas. Test HTTP feature belum terverifikasi: rute modul
//! belum terdaftar (pekerjaan koordinator) dan migrasi belum dijalankan terpusat —
//! lihat CATATAN `2026-12-16-identitas.md`. Semua test di sini murni domain
//! (tanpa aplikasi/DB), satu berkas per proses terdaftar usulan.

mod identitas_admin_pengguna;
mod identitas_daftar;
mod identitas_google;
mod identitas_masuk;
mod identitas_otp;
mod identitas_pemulihan_sandi;
mod identitas_profil;
mod identitas_token_sso;
mod identitas_verifikasi_email;
