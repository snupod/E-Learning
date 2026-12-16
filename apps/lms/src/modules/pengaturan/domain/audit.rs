//! Catatan audit: normalisasi sentinel kosong lama menjadi `None` (NULL di DB),
//! validasi aksi wajib, dan batas halaman daftar (padanan `audit.service.ts` lama).

use crate::kernel::galat::{Galat, JenisGalat};

/// Masukan audit berbentuk string seperti kontrak lama (`actorId` string bebas).
pub struct AuditMasuk {
    pub aktor_id: String,
    pub peran: String,
    pub aksi: String,
    pub tipe_target: String,
    pub id_target: String,
}

/// Audit siap simpan: sentinel `''` sudah menjadi `None`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AuditSiap {
    pub aktor_id: Option<u64>,
    pub peran: String,
    pub aksi: String,
    pub tipe_target: Option<String>,
    pub id_target: Option<String>,
}

fn tak_kosong(teks: &str) -> Option<String> {
    let terpangkas = teks.trim();
    if terpangkas.is_empty() {
        None
    } else {
        Some(terpangkas.to_owned())
    }
}

/// Id aktor: kosong atau bukan angka menjadi `None` (kolom id numerik tanpa constraint).
pub fn id_aktor(teks: &str) -> Option<u64> {
    let terpangkas = teks.trim();
    if terpangkas.is_empty() {
        None
    } else {
        terpangkas.parse::<u64>().ok()
    }
}

/// Normalisasi masukan audit menjadi bentuk siap simpan.
pub fn siapkan(masuk: &AuditMasuk) -> AuditSiap {
    AuditSiap {
        aktor_id: id_aktor(&masuk.aktor_id),
        peran: masuk.peran.trim().to_owned(),
        aksi: masuk.aksi.trim().to_owned(),
        tipe_target: tak_kosong(&masuk.tipe_target),
        id_target: tak_kosong(&masuk.id_target),
    }
}

/// Aksi wajib terisi (kolom `action` lama `required`).
pub fn validasi(masuk: &AuditMasuk) -> Result<(), Galat> {
    if masuk.aksi.trim().is_empty() {
        return Err(Galat::baru(JenisGalat::TidakValid, "Aksi wajib diisi"));
    }
    Ok(())
}

/// Batas daftar lama: `page` diklem 1..=500 (bawaan 1), `limit` 1..=100 (bawaan 50).
pub fn halaman_daftar(page: Option<u64>, limit: Option<u64>) -> (u64, u64) {
    let page = page.unwrap_or(1).clamp(1, 500);
    let limit = limit.unwrap_or(50).clamp(1, 100);
    (page, limit)
}
