//! Kontrak penyimpanan objek (S3/MinIO dan sejenisnya) untuk modul media.
//!
//! Trait murni: hanya `std`/`jiff`/kernel, tanpa menyebut framework. Adaptor nyata
//! (fitur `s3` framework) mendaftarkan implementasinya sebagai `dyn Penyimpan`;
//! modul media hanya mengenal kontrak ini lewat `Inject<dyn Penyimpan>`.
//! Metode mengembalikan future ter-box agar trait ini tetap bisa dipakai lewat
//! `dyn` tanpa dependensi tambahan.

use std::future::Future;
use std::pin::Pin;

use crate::kernel::galat::Galat;

/// Future ter-box yang dikembalikan metode kontrak penyimpanan.
pub type MasaDepan<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// URL presigned beserta umur berlakunya dalam detik.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TautanPresign {
    pub url: String,
    pub kedaluwarsa_dtk: u64,
}

/// Metadata satu objek hasil `head`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct KepalaObjek {
    pub ukuran_bytes: u64,
    pub mime: Option<String>,
}

/// Kontrak penyimpanan objek: presign unggah/unduh, keberadaan, metadata, dan isi.
///
/// Presign selalu ditandatangani untuk endpoint publik yang dibuka browser;
/// adaptor internal/server tidak disentuh pemakai kontrak.
pub trait Penyimpan: Send + Sync {
    /// Presign PUT untuk `key` dengan MIME dan ukuran yang ikut ditandatangani.
    fn presign_upload<'a>(
        &'a self,
        key: &'a str,
        mime: &'a str,
        size_bytes: u64,
        ttl_detik: u64,
    ) -> MasaDepan<'a, Result<TautanPresign, Galat>>;

    /// Presign GET (playback/unduh) untuk `key`.
    fn presign_download<'a>(&'a self, key: &'a str, ttl_detik: u64) -> MasaDepan<'a, Result<TautanPresign, Galat>>;

    /// Benarkah objek `key` ada di penyimpanan?
    fn exists<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<bool, Galat>>;

    /// Metadata objek `key`; `None` bila objek tidak ada.
    fn head<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<Option<KepalaObjek>, Galat>>;

    /// Isi objek `key` (untuk streaming gambar publik oleh server).
    fn ambil<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<Vec<u8>, Galat>>;

    /// Unggah (timpa) isi objek `key`; dipakai proses server yang menerbitkan
    /// berkas sendiri, seperti PDF sertifikat.
    fn unggah<'a>(&'a self, key: &'a str, isi: &'a [u8]) -> MasaDepan<'a, Result<(), Galat>>;
}
