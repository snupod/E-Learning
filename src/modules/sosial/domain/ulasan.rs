//! Aturan ulasan: nilai 1–5 dan agregat rata-rata satu desimal.

use crate::kernel::galat::{Galat, JenisGalat};

/// Nilai ulasan harus bilangan bulat 1 sampai 5 (skema lama `min 1, max 5`).
pub fn validasi_rating(rating: i64) -> Result<i64, Galat> {
    if rating < 1 {
        return Err(Galat::baru(JenisGalat::TidakValid, "Nilai minimal 1"));
    }
    if rating > 5 {
        return Err(Galat::baru(JenisGalat::TidakValid, "Nilai maksimal 5"));
    }
    Ok(rating)
}

/// Agregat course: (rating_avg dibulatkan 1 desimal, rating_count).
/// Daftar kosong menghasilkan (0, 0) seperti agregasi lama tanpa baris.
pub fn agregat_rating(nilai: &[i64]) -> (f64, i64) {
    if nilai.is_empty() {
        return (0.0, 0);
    }
    let total: i64 = nilai.iter().sum();
    let rata = total as f64 / nilai.len() as f64;
    ((rata * 10.0).round() / 10.0, nilai.len() as i64)
}
