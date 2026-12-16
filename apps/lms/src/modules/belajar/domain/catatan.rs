//! Isi catatan pribadi peserta per materi.

use crate::kernel::galat::{Galat, JenisGalat};

/// Panjang maksimum isi catatan (karakter setelah trim).
pub const MAKS_ISI_CATATAN: usize = 10_000;

/// Normalisasi isi catatan: trim dan batasi panjang.
pub fn normalisasi_isi_catatan(isi: &str) -> Result<String, Galat> {
    let bersih = isi.trim();
    if bersih.chars().count() > MAKS_ISI_CATATAN {
        return Err(Galat::baru(
            JenisGalat::TidakValid,
            "Isi catatan maksimal 10000 karakter",
        ));
    }
    Ok(bersih.to_owned())
}
