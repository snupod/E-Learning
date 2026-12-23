//! Model 2FA pengguna (tabel `two_factor_authentications`): rahasia TOTP
//! terenkripsi dan daftar hash kode pemulihan. Keduanya tidak pernah
//! ter-serialize ke klien.

use laravel::crypt::Encrypted;
use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct TwoFactorAuthentication {
    pub id: u64,
    pub user_id: u64,
    /// Rahasia TOTP base32, terenkripsi dengan APP_KEY.
    #[serde(skip)]
    pub secret: Encrypted<String>,
    /// Hash sandi kode pemulihan sekali pakai (JSON daftar teks).
    #[serde(skip)]
    #[default]
    pub recovery_codes: Json<Vec<String>>,
    /// Terisi setelah kode TOTP pertama terbukti; kosong = pengaturan tertunda.
    pub confirmed_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
