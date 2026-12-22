//! Gerbang checkout: syarat kursus berbayar, format kode kupon, dan bentuk
//! order id.

use crate::kernel::galat::{Galat, JenisGalat};

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Gerbang buat pembayaran kursus (urutan paritas lama):
/// belum terbit -> harga nol -> sudah terdaftar.
pub fn periksa_checkout_kursus(terbit: bool, harga: i64, sudah_terdaftar: bool) -> Result<(), Galat> {
    if !terbit {
        return Err(Galat::baru(JenisGalat::TidakAda, "Course tidak ditemukan"));
    }
    if harga <= 0 {
        return Err(tidak_valid("Course gratis, cukup enroll langsung"));
    }
    if sudah_terdaftar {
        return Err(Galat::baru(JenisGalat::Konflik, "Anda sudah terdaftar di course ini"));
    }
    Ok(())
}

/// Format kode kupon pada checkout (paritas skema lama): 3..40 karakter,
/// huruf/angka/tanda hubung. Mengembalikan kode ternormalisasi (uppercase).
pub fn periksa_format_kupon(kode: &str) -> Result<String, Galat> {
    let kode = kode.trim();
    if kode.chars().count() < 3 {
        return Err(tidak_valid("Kode kupon minimal 3 karakter"));
    }
    if kode.chars().count() > 40 {
        return Err(tidak_valid("Kode kupon maksimal 40 karakter"));
    }
    if !kode.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
        return Err(tidak_valid("Kode kupon hanya boleh huruf, angka, dan tanda hubung"));
    }
    Ok(kode.to_ascii_uppercase())
}

fn ujung_enam(id: u64) -> String {
    let teks = id.to_string();
    let mulai = teks.len().saturating_sub(6);
    teks[mulai..].to_owned()
}

/// Order id kursus (paritas lama): `lms-{course ujung 6}-{user ujung 6}-{epoch ms}`.
pub fn buat_order_id(course_id: u64, user_id: u64, epoch_ms: i64) -> String {
    format!("lms-{}-{}-{epoch_ms}", ujung_enam(course_id), ujung_enam(user_id))
}
