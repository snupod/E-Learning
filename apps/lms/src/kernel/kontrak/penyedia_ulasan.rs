//! Kontrak penyedia ulasan kursus lintas modul (dimiliki modul sosial).
//!
//! Trait murni: hanya `std`/`jiff`/kernel, tanpa kata framework dan tanpa
//! menyebut modul penyedia. Halaman detail kursus katalog butuh ulasan
//! peserta per kursus (termasuk nama penilai), tetapi katalog tidak boleh
//! mengimpor sosial (modul lebih lanjut di daftar modul); pemakai hanya
//! mengenal kontrak ini lewat `Inject<dyn PenyediaUlasan>`, implementasinya
//! didaftarkan adaptor di `src/adaptor/`.

use jiff::Timestamp;

use super::penyimpan::MasaDepan;
use crate::kernel::galat::Galat;

/// Satu ulasan peserta yang siap tampil di halaman publik.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UlasanTampil {
    pub rating: i64,
    pub review: String,
    pub mentor_reply: String,
    pub author_name: String,
    pub created_at: Timestamp,
}

/// Kontrak daftar ulasan satu kursus oleh modul sosial.
pub trait PenyediaUlasan: Send + Sync {
    /// Daftar ulasan terbaru satu kursus (maksimum sesuai batas penyedia).
    fn daftar_ulasan_kursus<'a>(&'a self, course_id: u64) -> MasaDepan<'a, Result<Vec<UlasanTampil>, Galat>>;
}
