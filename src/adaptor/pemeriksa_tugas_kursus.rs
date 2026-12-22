//! Adaptor kontrak [`PemeriksaTugasKursus`] ke actions publik modul belajar.
//!
//! Adaptor tipis: menerjemahkan operasi kontrak kernel menjadi pemanggilan
//! `hitung_tugas_kursus`/`salin_tugas_kursus` belajar, modul pemilik tabel
//! tugas. Pendaftaran singleton-nya ada di `src/app.rs`.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::pemeriksa_tugas_kursus::{HitunganTugas, PemeriksaTugasKursus, PetaKurikulum};
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::belajar::actions::{hitung_tugas_kursus, salin_tugas_kursus};

/// Pemeriksa tugas kursus lewat modul belajar.
pub struct TugasBelajar;

impl PemeriksaTugasKursus for TugasBelajar {
    fn hitung_tugas<'a>(&'a self, course_id: u64) -> MasaDepan<'a, Result<HitunganTugas, Galat>> {
        Box::pin(async move { hitung_tugas_kursus(course_id).await })
    }

    fn salin_tugas<'a>(&'a self, asal: u64, tujuan: u64, peta: &'a PetaKurikulum) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move { salin_tugas_kursus(asal, tujuan, peta).await })
    }
}
