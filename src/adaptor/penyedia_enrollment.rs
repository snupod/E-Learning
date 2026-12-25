//! Adaptor kontrak [`PenyediaEnrollment`] ke actions publik modul belajar.
//!
//! Adaptor tipis: menerjemahkan operasi kontrak kernel menjadi pemanggilan
//! `ringkasan_enrollment` belajar, modul pemilik tabel enrollments.
//! Pendaftaran singleton-nya ada di `src/app.rs`.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::penyedia_enrollment::{PenyediaEnrollment, RingkasanEnrollment};
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::belajar::actions::ringkasan_enrollment;

/// Penyedia status enrollment lewat modul belajar.
pub struct EnrollmentBelajar;

impl PenyediaEnrollment for EnrollmentBelajar {
    fn cek_enrollment<'a>(
        &'a self,
        user_id: u64,
        course_id: u64,
    ) -> MasaDepan<'a, Result<Option<RingkasanEnrollment>, Galat>> {
        Box::pin(async move { ringkasan_enrollment(user_id, course_id).await })
    }
}

