//! Aturan pendaftaran kursus: sumber enrollment dan gerbang terbit/berbayar.

use crate::kernel::galat::{Galat, JenisGalat};

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Sumber enrollment (`enrollments.source`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SumberEnrollment {
    #[default]
    Free,
    Purchased,
    Manual,
}

impl SumberEnrollment {
    pub const SEMUA: [SumberEnrollment; 3] = [
        SumberEnrollment::Free,
        SumberEnrollment::Purchased,
        SumberEnrollment::Manual,
    ];

    pub fn as_str(&self) -> &'static str {
        match self {
            SumberEnrollment::Free => "free",
            SumberEnrollment::Purchased => "purchased",
            SumberEnrollment::Manual => "manual",
        }
    }

    pub fn dari_str(teks: &str) -> Option<SumberEnrollment> {
        SumberEnrollment::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Pemilik kursus atau admin boleh hal-hal yang peserta biasa tidak boleh.
pub fn pemilik_atau_admin(is_admin: bool, mentor_id: u64, user_id: u64) -> bool {
    is_admin || mentor_id == user_id
}

/// Gerbang enroll biasa, urutan sama seperti perilaku lama:
/// belum terbit -> sudah terdaftar -> berbayar belum dibayar.
pub fn periksa_enroll_baru(
    terbit: bool,
    bebas_gerbang: bool,
    sudah_terdaftar: bool,
    harga: i64,
    sumber: SumberEnrollment,
) -> Result<(), Galat> {
    if !terbit && !bebas_gerbang {
        return Err(tidak_valid("Course belum terbit"));
    }
    if sudah_terdaftar {
        return Err(Galat::baru(JenisGalat::Konflik, "Anda sudah terdaftar di course ini"));
    }
    if harga > 0 && !matches!(sumber, SumberEnrollment::Purchased | SumberEnrollment::Manual) && !bebas_gerbang {
        return Err(tidak_valid("Course berbayar, selesaikan pembayaran terlebih dahulu"));
    }
    Ok(())
}

/// Gerbang grant admin: kursus wajib terbit (duplikat ditangani pemanggil
/// dengan mengembalikan enrollment lama, sebelum pemeriksaan ini).
pub fn periksa_grant_manual(terbit: bool) -> Result<(), Galat> {
    if !terbit {
        return Err(tidak_valid("Course belum terbit"));
    }
    Ok(())
}
