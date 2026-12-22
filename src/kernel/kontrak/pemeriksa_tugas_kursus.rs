//! Kontrak tugas kursus lintas modul (dimiliki modul belajar).
//!
//! Trait murni: hanya `std`/`jiff`/kernel, tanpa kata framework dan tanpa
//! menyebut modul penyedia. Katalog menghitung tugas saat menyusun checklist
//! kelengkapan dan menyalinnya saat kursus diduplikasi, tetapi katalog (modul
//! lebih dasar) tidak boleh mengimpor belajar; pemakai hanya mengenal kontrak
//! ini, implementasinya didaftarkan adaptor di `src/adaptor/`.

use super::penyimpan::MasaDepan;
use crate::kernel::galat::Galat;

/// Hitungan tugas satu kursus untuk checklist kelengkapan katalog.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct HitunganTugas {
    /// Tugas esai.
    pub esai: u64,
    /// Tugas pilihan ganda yang punya minimal satu soal.
    pub mcq_bermuat: u64,
}

/// Peta id kurikulum lama ke id baru saat kursus disalin.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PetaKurikulum {
    /// Pasangan (id bab lama, id bab baru).
    pub section: Vec<(u64, u64)>,
    /// Pasangan (id sub-bab lama, id sub-bab baru).
    pub sub_section: Vec<(u64, u64)>,
}

impl PetaKurikulum {
    /// Id bab baru untuk id bab lama.
    pub fn section_baru(&self, lama: u64) -> Option<u64> {
        pasangan(&self.section, lama)
    }

    /// Id sub-bab baru untuk id sub-bab lama.
    pub fn sub_section_baru(&self, lama: u64) -> Option<u64> {
        pasangan(&self.sub_section, lama)
    }
}

fn pasangan(peta: &[(u64, u64)], lama: u64) -> Option<u64> {
    peta.iter().find(|(l, _)| *l == lama).map(|(_, baru)| *baru)
}

/// Kontrak tugas kursus: hitungan untuk kelengkapan dan salin saat duplikasi.
pub trait PemeriksaTugasKursus: Send + Sync {
    /// Hitung tugas satu kursus untuk checklist kelengkapan.
    fn hitung_tugas<'a>(&'a self, course_id: u64) -> MasaDepan<'a, Result<HitunganTugas, Galat>>;

    /// Salin tugas beserta soalnya dari kursus `asal` ke `tujuan`, memetakan
    /// penempatan bab/sub-bab lewat `peta`. Pengumpulan siswa tidak disalin.
    fn salin_tugas<'a>(&'a self, asal: u64, tujuan: u64, peta: &'a PetaKurikulum) -> MasaDepan<'a, Result<(), Galat>>;
}
