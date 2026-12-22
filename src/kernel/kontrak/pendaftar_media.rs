//! Kontrak pencatatan berkas terbitan server ke modul media.
//!
//! Modul yang menerbitkan berkas sendiri (mis. PDF sertifikat) tidak menulis
//! tabel media; mereka menyerahkan metadata lewat kontrak ini dan modul media
//! yang mencatat barisnya. Trait murni: hanya std dan kernel.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::penyimpan::MasaDepan;

/// Berkas PDF sertifikat yang diterbitkan server dan perlu dicatat modul media.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BerkasSertifikat {
    /// Key objek di penyimpanan, pola `certificates/<KODE>.pdf`.
    pub key: String,
    pub mime: String,
    pub ukuran_bytes: u64,
    /// Pemilik sertifikat (penerima) sekaligus pemilik baris media.
    pub pemilik_user_id: u64,
    pub course_id: u64,
}

/// Kontrak modul media: catat berkas terbitan server sebagai baris media.
pub trait PendaftarMedia: Send + Sync {
    /// Catat PDF sertifikat sebagai media jenis sertifikat, idempoten per key.
    fn catat_sertifikat<'a>(&'a self, berkas: BerkasSertifikat) -> MasaDepan<'a, Result<(), Galat>>;
}
