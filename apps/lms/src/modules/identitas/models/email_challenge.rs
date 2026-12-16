//! Model challenge email milik modul identitas (tabel `email_challenges`).
//!
//! Sesi tertunda 30 menit: pendaftaran menunggu kode, atau tautan Google menunggu
//! verifikasi kotak surat. `name`/`password_hash` terisi untuk pendaftaran tertunda,
//! `user_id`/`google_subject` untuk tautan Google. Aturan waktunya di `domain::challenge`.

use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct EmailChallenge {
    pub id: u64,
    /// HMAC-SHA256 challenge id; id asli hanya dipegang pemanggil.
    pub token_hash: String,
    pub email: String,
    /// HMAC-SHA256 atas `challenge_id:kode` — kode asli tidak pernah disimpan.
    pub code_hash: String,
    /// Nama pendaftar (hanya pendaftaran tertunda).
    pub name: Option<String>,
    /// Hash bcrypt sandi pendaftar (hanya pendaftaran tertunda; sandi asli dibuang).
    pub password_hash: Option<String>,
    pub google_subject: Option<String>,
    /// Akun yang akan ditautkan dengan Google (hanya alur tautan).
    pub user_id: Option<u64>,
    #[default]
    pub attempts: i64,
    #[default]
    pub send_count: i64,
    pub code_expires_at: Timestamp,
    pub resend_available_at: Timestamp,
    pub expires_at: Timestamp,
}
