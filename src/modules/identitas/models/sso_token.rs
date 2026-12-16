//! Model token SSO milik modul identitas (tabel `sso_tokens`).
//!
//! Token sekali pakai berumur 60 detik untuk memindahkan sesi ke aplikasi ekosistem.
//! Hanya `token_hash` yang disimpan; token ditandai terpakai secara atomik saat ditukar.
//! Aturannya di `domain::sso`.

use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct SsoToken {
    pub id: u64,
    pub token_hash: String,
    pub user_id: u64,
    /// Aplikasi penerima, bawaan `ai-tools`.
    #[default]
    pub app_id: String,
    pub expires_at: Timestamp,
    pub used_at: Option<Timestamp>,
    #[default]
    pub user_agent: String,
}
