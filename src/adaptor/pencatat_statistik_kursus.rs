//! Adaptor kontrak [`PencatatStatistikKursus`] ke actions publik modul katalog.
//!
//! Adaptor tipis: menerjemahkan operasi parsial kontrak kernel menjadi
//! `hitung_ulang_counter` katalog, satu-satunya titik integrasi penulisan
//! counter kursus. Pendaftaran singleton-nya ada di `src/app.rs`.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::pencatat_statistik_kursus::PencatatStatistikKursus;
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::katalog::actions::{PerubahanCounter, hitung_ulang_counter};

/// Pencatat statistik kursus lewat modul katalog.
pub struct StatistikKatalog;

impl PencatatStatistikKursus for StatistikKatalog {
    fn catat_jumlah_siswa<'a>(&'a self, course_id: u64, jumlah: i64) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            hitung_ulang_counter(course_id, PerubahanCounter::JumlahSiswa(jumlah))
                .await
                .map(|_| ())
        })
    }

    fn catat_rating<'a>(&'a self, course_id: u64, rata: f64, jumlah: i64) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            hitung_ulang_counter(course_id, PerubahanCounter::Rating { rata, jumlah })
                .await
                .map(|_| ())
        })
    }
}
