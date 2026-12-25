//! Kontrak penyedia status pendaftaran kursus lintas modul (dimiliki modul belajar).
//!
//! Trait murni: hanya `std`/kernel, tanpa kata framework dan tanpa menyebut
//! modul penyedia. Halaman detail kursus katalog butuh status enrollment awal
//! peserta agar tidak memicu request `GET /api/enrollments/{id}` yang 403 saat
//! belum terdaftar.

use super::penyimpan::MasaDepan;
use crate::kernel::galat::Galat;

/// Ringkasan pendaftaran peserta untuk satu kursus.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RingkasanEnrollment {
    pub id: u64,
    pub course_id: u64,
    pub progress_percent: i64,
}

/// Kontrak cek status pendaftaran satu pengguna pada satu kursus.
pub trait PenyediaEnrollment: Send + Sync {
    /// Kembalikan ringkasan enrollment bila pengguna terdaftar, atau `None`.
    fn cek_enrollment<'a>(
        &'a self,
        user_id: u64,
        course_id: u64,
    ) -> MasaDepan<'a, Result<Option<RingkasanEnrollment>, Galat>>;
}

