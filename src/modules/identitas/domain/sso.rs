//! Aturan token SSO sekali pakai (tabel `sso_tokens`): umur 60 detik untuk memindahkan
//! sesi ke aplikasi ekosistem di domain lain (bawaan `ai-tools`).
//!
//! Paritas lama: token disimpan ter-hash, ditandai terpakai secara atomik saat ditukar
//! (sekali saja, termasuk bila ternyata sudah kedaluwarsa), lalu umur & akun diperiksa.

use jiff::{Span, Timestamp};

/// Umur token SSO dalam detik.
pub const TTL_DETIK: i64 = 60;
/// Aplikasi penerima bawaan bila pemanggil tidak menyebut lain.
pub const APLIKASI_BAWAAN: &str = "ai-tools";

/// Keadaan token SSO pada suatu saat.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeadaanToken {
    /// Belum terpakai dan belum lewat umur.
    Aktif,
    /// Sudah pernah ditukar.
    Terpakai,
    /// Sudah melewati umur (batas tepat = kedaluwarsa).
    Kedaluwarsa,
}

/// Nilai keadaan token pada `sekarang`.
pub fn nilai(expires_at: Timestamp, used_at: Option<Timestamp>, sekarang: Timestamp) -> KeadaanToken {
    if used_at.is_some() {
        KeadaanToken::Terpakai
    } else if sekarang >= expires_at {
        KeadaanToken::Kedaluwarsa
    } else {
        KeadaanToken::Aktif
    }
}

/// Akhir umur token yang diterbitkan pada `sekarang`.
pub fn berakhir_pada(sekarang: Timestamp) -> Timestamp {
    sekarang
        .checked_add(Span::new().seconds(TTL_DETIK))
        .expect("tambah TTL SSO tidak meluap")
}

/// URL pengembalian aplikasi penerima: `<url aplikasi>/callback?token=<token>`,
/// tahan terhadap trailing slash di konfigurasi URL (paritas lama).
pub fn url_pengembalian(url_aplikasi: &str, token: &str) -> String {
    format!("{}/callback?token={token}", url_aplikasi.trim_end_matches('/'))
}
