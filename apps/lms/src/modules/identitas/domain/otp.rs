//! Aturan kode OTP sekali pakai (tabel `auth_otps`): umur 10 menit, maks 5 percobaan.
//!
//! Paritas lama: `verifyOtp` menambah percobaan secara atomik, lalu mengklaim (menghapus)
//! record hanya bila hash kode cocok — kode yang benar terpakai sekali, kode salah tetap
//! dihitung sebagai percobaan. Keputusan murni di sini; klaim atomiknya di lapisan aksi.

use jiff::Timestamp;

/// Umur kode OTP dalam detik (10 menit, sama dengan lama).
pub const TTL_DETIK: i64 = 600;
/// Percobaan verifikasi maksimum sebelum kode tidak bisa dipakai lagi.
pub const MAKS_PERCOBAAN: i64 = 5;
/// Tujuan baku baris OTP pendaftaran.
pub const TUJUAN_DAFTAR: &str = "register";

/// Hasil pemeriksaan satu baris OTP pada suatu saat.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeputusanVerifikasi {
    /// Masih boleh dicoba/diklaim.
    Boleh,
    /// Saat ini sudah melewati `expires_at` (batas tepat = kedaluwarsa).
    Kedaluwarsa,
    /// Percobaan sudah mencapai batas.
    PercobaanHabis,
}

/// Nilai status baris OTP untuk percobaan pada `sekarang`.
pub fn nilai_verifikasi(expires_at: Timestamp, attempts: i64, sekarang: Timestamp) -> KeputusanVerifikasi {
    if sekarang >= expires_at {
        KeputusanVerifikasi::Kedaluwarsa
    } else if attempts >= MAKS_PERCOBAAN {
        KeputusanVerifikasi::PercobaanHabis
    } else {
        KeputusanVerifikasi::Boleh
    }
}

/// Akhir umur kode yang dibuat pada `dibuat`.
pub fn berakhir_pada(dibuat: Timestamp) -> Timestamp {
    dibuat
        .checked_add(jiff::Span::new().seconds(TTL_DETIK))
        .expect("tambah TTL OTP tidak meluap")
}

/// Tujuan baris OTP pemulihan untuk satu challenge: `reset:<hash challenge>` (pola lama).
/// Hash challenge-nya yang unik per permintaan, bukan challenge id mentahnya.
pub fn tujuan_pemulihan(hash_challenge: &str) -> String {
    format!("reset:{hash_challenge}")
}

/// Bentuk kode: tepat 6 digit ASCII (kode dibuat selalu 6 digit, angka awal nol dipertahankan).
pub fn kode_valid(kode: &str) -> bool {
    kode.len() == 6 && kode.bytes().all(|byte| byte.is_ascii_digit())
}

/// Kode dari angka: selalu 6 digit dengan nol di depan bila perlu (`7` → `"000007"`).
pub fn kode_dari(angka: u32) -> String {
    format!("{angka:06}")
}
