//! Model OTP milik modul identitas (tabel `auth_otps`).
//!
//! Satu baris per `(email, purpose)`: pendaftaran memakai purpose `register`,
//! pemulihan memakai `reset:<hash challenge>` agar tiap permintaan punya kode sendiri.
//! Hanya `code_hash` yang disimpan; umur dan jumlah percobaan diatur di `domain::otp`.

use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct AuthOtp {
    pub id: u64,
    pub email: String,
    /// HMAC-SHA256 kode (kunci rahasia aplikasi) — kode asli tidak pernah disimpan.
    pub code_hash: String,
    /// `register` (bawaan) atau `reset:<hash>` untuk pemulihan.
    #[default]
    pub purpose: String,
    pub expires_at: Timestamp,
    #[default]
    pub attempts: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
