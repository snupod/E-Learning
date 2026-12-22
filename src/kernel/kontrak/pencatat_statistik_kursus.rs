//! Kontrak penulisan statistik kursus lintas modul (dimiliki katalog).
//!
//! Trait murni: hanya `std`/`jiff`/kernel, tanpa kata framework dan tanpa
//! menyebut modul penyedia. Belajar mencatat jumlah siswa dan sosial mencatat
//! rating kursus; keduanya hanya mengenal kontrak ini lewat
//! `Inject<dyn PencatatStatistikKursus>`, sehingga tidak ada modul yang
//! mempertahankan angka milik modul lain secara manual.

use super::penyimpan::MasaDepan;
use crate::kernel::galat::Galat;

/// Kontrak penulisan counter kursus: tiap pemanggil hanya menulis bagiannya.
pub trait PencatatStatistikKursus: Send + Sync {
    /// Catat jumlah siswa kursus (nilai negatif dianggap nol oleh penyedia).
    fn catat_jumlah_siswa<'a>(&'a self, course_id: u64, jumlah: i64) -> MasaDepan<'a, Result<(), Galat>>;

    /// Catat agregat rating kursus (rata-rata dibatasi 0..=5, jumlah minimal nol).
    fn catat_rating<'a>(&'a self, course_id: u64, rata: f64, jumlah: i64) -> MasaDepan<'a, Result<(), Galat>>;
}
