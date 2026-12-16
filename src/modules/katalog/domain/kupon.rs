//! Aturan kupon: normalisasi kode, syarat pembuatan, validasi pemakaian,
//! dan hitung potongan (persen dibulatkan, dijepit 0..harga).

use jiff::Timestamp;

use crate::kernel::galat::{Galat, JenisGalat};

fn galat(jenis: JenisGalat, pesan: impl Into<String>) -> Galat {
    Galat::baru(jenis, pesan)
}

/// Jenis diskon (`coupons.discount_type`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum JenisDiskon {
    Percent,
    Fixed,
}

impl JenisDiskon {
    pub const SEMUA: [JenisDiskon; 2] = [JenisDiskon::Percent, JenisDiskon::Fixed];

    pub fn as_str(&self) -> &'static str {
        match self {
            JenisDiskon::Percent => "percent",
            JenisDiskon::Fixed => "fixed",
        }
    }

    pub fn dari_str(teks: &str) -> Option<JenisDiskon> {
        JenisDiskon::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Fakta kupon untuk validasi pemakaian.
#[derive(Clone, Copy, Debug)]
pub struct FaktaKupon {
    pub aktif: bool,
    pub valid_until: Option<Timestamp>,
    pub max_uses: i64,
    pub used_count: i64,
    pub jenis: JenisDiskon,
    pub nilai: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct HasilKupon {
    pub potongan: i64,
    pub harga_akhir: i64,
}

/// Kode kupon selalu huruf besar tanpa spasi pinggir.
pub fn normalisasi_kode(kode: &str) -> String {
    kode.trim().to_ascii_uppercase()
}

/// Syarat pembuatan kupon (meniru skema lama).
pub fn periksa_pembuatan_kupon(jenis: JenisDiskon, nilai: i64) -> Result<(), Galat> {
    if nilai < 1 {
        return Err(galat(JenisGalat::TidakValid, "Nilai diskon minimal 1"));
    }
    if jenis == JenisDiskon::Percent && nilai > 90 {
        return Err(galat(JenisGalat::TidakValid, "Diskon persen maksimal 90%"));
    }
    Ok(())
}

/// Potongan: persen dibulatkan ke rupiah terdekat, lalu dijepit 0..harga.
pub fn hitung_potongan(jenis: JenisDiskon, nilai: i64, harga: i64) -> i64 {
    let mentah = match jenis {
        JenisDiskon::Percent => ((harga as i128 * nilai as i128 + 50) / 100) as i64,
        JenisDiskon::Fixed => nilai,
    };
    mentah.clamp(0, harga.max(0))
}

/// Validasi kupon untuk satu pembelian. `berlaku` adalah keputusan cakupan
/// (subset courseIds, atau semua kursus mentor bila cakupan kosong) dari
/// lapisan actions yang membaca database.
pub fn validasi_kupon(fakta: &FaktaKupon, sekarang: Timestamp, harga: i64, berlaku: bool) -> Result<HasilKupon, Galat> {
    if !fakta.aktif {
        return Err(galat(JenisGalat::AturanBisnis, "Kupon tidak valid atau sudah nonaktif"));
    }
    if let Some(batas) = fakta.valid_until
        && batas < sekarang
    {
        return Err(galat(JenisGalat::AturanBisnis, "Kupon sudah kedaluwarsa"));
    }
    if fakta.max_uses > 0 && fakta.used_count >= fakta.max_uses {
        return Err(galat(JenisGalat::AturanBisnis, "Kuota pemakaian kupon sudah habis"));
    }
    if !berlaku {
        return Err(galat(
            JenisGalat::AturanBisnis,
            "Kupon ini tidak berlaku untuk kursus yang dipilih",
        ));
    }
    let potongan = hitung_potongan(fakta.jenis, fakta.nilai, harga);
    Ok(HasilKupon {
        potongan,
        harga_akhir: harga - potongan,
    })
}
