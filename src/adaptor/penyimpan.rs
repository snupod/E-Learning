//! Adaptor nyata kontrak [`Penyimpan`] memakai disk S3 framework (fitur `s3`).
//!
//! Dua disk dibangun on-demand dari section config
//! [`Penyimpanan`](crate::config::penyimpanan::Penyimpanan) (`S3_*`):
//! - internal (`S3_ENDPOINT`): `head`/`exists`/`ambil` dari dalam server;
//! - publik (`S3_PUBLIC_ENDPOINT`, jatuh ke endpoint internal bila kosong):
//!   khusus menandatangani presign — URL presigned terikat host penandatangan,
//!   jadi presign wajib memakai endpoint yang dibuka browser.
//!
//! Kedua disk memakai bucket/region/kredensial yang sama dan path-style bila
//! `S3_FORCE_PATH_STYLE=true` (MinIO lokal).
//!
//! Deviasi dari rancangan awal: API disk framework
//! (`temporary_upload_url`) tidak menerima header untuk ditandatangani,
//! sehingga `Content-Type`/`Content-Length` TIDAK ikut ditandatangani pada
//! presign unggah (hanya host, sama seperti presign framework lainnya).
//! Konsekuensinya ukuran akhir divalidasi actions media lewat `head` nyata
//! pada complete, bukan oleh tanda tangan. Menandatangani header itu butuh
//! klien S3 langsung di luar API disk framework — dicatat di
//! CATATAN/2026-12-16-integrasi-batch2.md.

use std::time::Duration;

use laravel::config::filesystems::S3Disk;
use laravel::container::singleton;
use laravel::storage::{Disk, NotFound, build};

use crate::adaptor::galat::ke_galat_framework;
use crate::config::penyimpanan::Penyimpanan;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::penyimpan::{KepalaObjek, MasaDepan, Penyimpan, TautanPresign};

/// Teks section opsional yang sudah di-trim; kosong/hilang menjadi string kosong.
fn teks(nilai: &Option<String>) -> String {
    nilai.as_deref().unwrap_or("").trim().to_owned()
}

/// Satu disk S3 on-demand dari section config untuk endpoint yang diberikan.
fn buat_disk(config: &Penyimpanan, endpoint: &Option<String>) -> laravel::Result<Disk> {
    let bucket = teks(&config.bucket);
    if bucket.is_empty() {
        return Err(ke_galat_framework(Galat::baru(
            JenisGalat::Sistem,
            "S3_BUCKET belum diatur; penyimpanan objek tidak dikonfigurasi",
        )));
    }
    let region = teks(&config.region);
    let region = if region.is_empty() { "us-east-1" } else { &region };
    let mut disk = S3Disk::new(bucket, region);
    let endpoint = teks(endpoint);
    if !endpoint.is_empty() {
        disk = disk.endpoint(endpoint);
    }
    if config.force_path_style {
        disk = disk.path_style();
    }
    let akses = teks(&config.access_key);
    let rahasia = teks(&config.secret_key);
    if !akses.is_empty() && !rahasia.is_empty() {
        disk = disk.credentials(akses, rahasia);
    }
    build(disk)
}

/// Penyimpan S3/MinIO nyata: internal untuk baca server, publik untuk presign.
pub struct PenyimpanS3 {
    internal: Disk,
    publik: Disk,
}

impl Penyimpan for PenyimpanS3 {
    fn presign_upload<'a>(
        &'a self,
        key: &'a str,
        _mime: &'a str,
        _size_bytes: u64,
        ttl_detik: u64,
    ) -> MasaDepan<'a, Result<TautanPresign, Galat>> {
        Box::pin(async move {
            // Deviasi tercatat di doc modul: mime/ukuran tidak ditandatangani
            // karena API disk framework tidak mendukung header bertanda tangan.
            let tertanda = self
                .publik
                .temporary_upload_url(key, Duration::from_secs(ttl_detik))
                .await
                .map_err(crate::adaptor::galat::dari_galat_framework)?;
            Ok(TautanPresign {
                url: tertanda.url,
                kedaluwarsa_dtk: ttl_detik,
            })
        })
    }

    fn presign_download<'a>(&'a self, key: &'a str, ttl_detik: u64) -> MasaDepan<'a, Result<TautanPresign, Galat>> {
        Box::pin(async move {
            let url = self
                .publik
                .temporary_url(key, Duration::from_secs(ttl_detik))
                .await
                .map_err(crate::adaptor::galat::dari_galat_framework)?;
            Ok(TautanPresign {
                url,
                kedaluwarsa_dtk: ttl_detik,
            })
        })
    }

    fn exists<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<bool, Galat>> {
        Box::pin(async move {
            self.internal
                .exists(key)
                .await
                .map_err(crate::adaptor::galat::dari_galat_framework)
        })
    }

    fn head<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<Option<KepalaObjek>, Galat>> {
        Box::pin(async move {
            match self.internal.metadata(key).await {
                Ok(metadata) => Ok(Some(KepalaObjek {
                    ukuran_bytes: metadata.size,
                    mime: metadata.content_type,
                })),
                Err(error) if error.is::<NotFound>() => Ok(None),
                Err(error) => Err(crate::adaptor::galat::dari_galat_framework(error)),
            }
        })
    }

    fn ambil<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<Vec<u8>, Galat>> {
        Box::pin(async move {
            // Disk::get berbatas 8 MiB — kontrak ini memang untuk gambar raw.
            let bytes = self
                .internal
                .get(key)
                .await
                .map_err(crate::adaptor::galat::dari_galat_framework)?;
            Ok(bytes.to_vec())
        })
    }

    fn unggah<'a>(&'a self, key: &'a str, isi: &'a [u8]) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            self.internal
                .put(key, isi)
                .await
                .map_err(crate::adaptor::galat::dari_galat_framework)
        })
    }
}

/// Daftarkan penyimpan S3 nyata sebagai kontrak `dyn Penyimpan` di container.
#[singleton(as = dyn Penyimpan)]
async fn daftar_penyimpan_s3() -> laravel::Result<PenyimpanS3> {
    let config = laravel::config();
    let penyimpanan: &Penyimpanan = config.section();
    let internal = buat_disk(penyimpanan, &penyimpanan.endpoint)?;
    let publik = if teks(&penyimpanan.public_endpoint).is_empty() {
        buat_disk(penyimpanan, &penyimpanan.endpoint)?
    } else {
        buat_disk(penyimpanan, &penyimpanan.public_endpoint)?
    };
    Ok(PenyimpanS3 { internal, publik })
}
