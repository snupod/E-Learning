//! Pesan kontak publik: normalisasi dan validasi padanan `contact.schemas.ts` lama.

use crate::kernel::galat::{Galat, JenisGalat};

pub const NAMA_MIN: usize = 2;
pub const NAMA_MAKS: usize = 160;
pub const EMAIL_MAKS: usize = 254;
pub const ORGANISASI_MAKS: usize = 160;
pub const TOPIK_MIN: usize = 2;
pub const TOPIK_MAKS: usize = 80;
pub const PESAN_MIN: usize = 10;
pub const PESAN_MAKS: usize = 1500;

/// Masukan pesan kontak mentah dari pemanggil.
pub struct KontakMasuk {
    pub nama: String,
    pub email: String,
    pub organisasi: String,
    pub topik: String,
    pub pesan: String,
}

/// Pesan kontak ternormalisasi: semua field terpangkas, email huruf kecil.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct KontakSiap {
    pub nama: String,
    pub email: String,
    pub organisasi: String,
    pub topik: String,
    pub pesan: String,
}

fn jumlah(teks: &str) -> usize {
    teks.chars().count()
}

/// Format email sederhana: satu `@`, lokal dan domain terisi, domain ber-titik, tanpa spasi.
pub fn email_valid(teks: &str) -> bool {
    if teks.chars().any(char::is_whitespace) || jumlah(teks) > EMAIL_MAKS {
        return false;
    }
    let mut bagian = teks.split('@');
    let (Some(lokal), Some(domain), None) = (bagian.next(), bagian.next(), bagian.next()) else {
        return false;
    };
    !lokal.is_empty()
        && !domain.is_empty()
        && domain.contains('.')
        && !domain.starts_with('.')
        && !domain.ends_with('.')
}

fn galat(pesan: &'static str) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Normalisasi dan validasi pesan kontak; kegagalan pertama dilaporkan.
pub fn siapkan(masuk: &KontakMasuk) -> Result<KontakSiap, Galat> {
    let siap = KontakSiap {
        nama: masuk.nama.trim().to_owned(),
        email: masuk.email.trim().to_lowercase(),
        organisasi: masuk.organisasi.trim().to_owned(),
        topik: masuk.topik.trim().to_owned(),
        pesan: masuk.pesan.trim().to_owned(),
    };
    if !(NAMA_MIN..=NAMA_MAKS).contains(&jumlah(&siap.nama)) {
        return Err(galat("Nama minimal 2 karakter"));
    }
    if !email_valid(&siap.email) {
        return Err(galat("Format email tidak valid"));
    }
    if jumlah(&siap.organisasi) > ORGANISASI_MAKS {
        return Err(galat("Organisasi maksimal 160 karakter"));
    }
    if !(TOPIK_MIN..=TOPIK_MAKS).contains(&jumlah(&siap.topik)) {
        return Err(galat("Pilih kebutuhan"));
    }
    if !(PESAN_MIN..=PESAN_MAKS).contains(&jumlah(&siap.pesan)) {
        return Err(galat("Pesan minimal 10 karakter"));
    }
    Ok(siap)
}

/// Escape HTML untuk isi email meneruskan pesan (port `escapeHtml` lama).
pub fn escape_html(teks: &str) -> String {
    teks.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
