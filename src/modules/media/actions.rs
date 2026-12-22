//! Kasus pakai modul media: presign unggah, konfirmasi complete, playback
//! terotorisasi, raw publik, dan klaim antrean thumbnail.
//!
//! Penyimpanan hanya lewat kontrak kernel [`Penyimpan`] (di-inject handler);
//! tidak ada SDK S3 langsung di sini. Relasi lintas modul untuk matriks
//! playback diterima sebagai [`KonteksRelasi`] dari pemanggil; bila baris
//! media membawa `course_id`, actions menurunkan sisanya di sini dari API
//! publik katalog (pemilik/published/promo) dan belajar (terdaftar).
//! Modul media sendiri menurunkan kepemilikan sertifikat/lampiran dari
//! pemilik baris media.

use laravel::model::{create, update};
use serde::Serialize;

use super::domain::media as domain;
use super::models::{JenisMedia, Media, StatusMedia};
use crate::adaptor::galat::dari_galat_framework;
use crate::config::penyimpanan::Penyimpanan;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::hasil::HasilProses;
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::belajar::actions as belajar_actions;
use crate::modules::identitas::domain::akun::{PERAN_ADMIN, PERAN_MENTOR};
use crate::modules::katalog::models::Course;

fn sistem(e: laravel::Error) -> Galat {
    dari_galat_framework(e)
}

fn gagal<T>(galat: Galat) -> HasilProses<T> {
    HasilProses::Gagal(galat)
}

/// TTL dari section config `Penyimpanan` (`S3_UPLOAD_TTL_SEC`/
/// `S3_PLAYBACK_TTL_SEC`); kosong/tak positif jatuh ke bawaan domain.
fn ttl_dari_section(nilai: Option<u64>, bawaan: u64) -> u64 {
    nilai.filter(|ttl| *ttl > 0).unwrap_or(bawaan)
}

/// Masukan presign unggah dari handler (sudah diterjemahkan dari HTTP).
pub struct PresignMasuk {
    pub kind: String,
    pub filename: String,
    pub content_type: String,
    pub size_bytes: u64,
    pub course_id: Option<u64>,
    pub attachment_ref: Option<String>,
}

/// Bentuk presign unggah untuk respons (padanan `PresignedUpload` lama).
#[derive(Serialize)]
pub struct PresignDto {
    pub key: String,
    pub url: String,
    pub expires_in: u64,
    pub kind: String,
}

/// Bentuk presign playback untuk respons (padanan `PresignedDownload` lama).
#[derive(Serialize)]
pub struct PlaybackDto {
    pub key: String,
    pub url: String,
    pub expires_in: u64,
}

/// Bentuk baris media hasil complete.
#[derive(Serialize)]
pub struct MediaDto {
    pub key: String,
    pub kind: String,
    pub mime: String,
    pub size_bytes: u64,
    pub status: String,
    pub thumbnail_key: Option<String>,
}

/// Hasil klaim thumbnail: key varian utama (padanan balik complete lama).
#[derive(Serialize)]
pub struct ThumbnailDto {
    pub key: String,
}

/// Relasi lintas modul untuk matriks playback; pemanggil integrasi mengisi
/// dari katalog (pemilik/published course) dan belajar (terdaftar/sertifikat/
/// submission), semuanya default `false` bila tak diketahui.
#[derive(Clone, Debug, Default)]
pub struct KonteksRelasi {
    pub pemilik_course: bool,
    pub terdaftar: bool,
    pub pemilik_sertifikat: bool,
    pub pemilik_lampiran: bool,
    pub course_published: bool,
    pub promo: bool,
}

fn jenis_dari(teks: &str) -> HasilProses<domain::JenisMedia> {
    match domain::JenisMedia::dari_str(teks) {
        Some(jenis) => HasilProses::Sukses(jenis),
        None => gagal(Galat::baru(
            JenisGalat::TidakValid,
            format!("Jenis media {teks} tidak dikenal"),
        )),
    }
}

fn dto_dari(media: &Media) -> MediaDto {
    MediaDto {
        key: media.key.clone(),
        kind: media.kind.sebagai_str().to_owned(),
        mime: media.mime.clone(),
        size_bytes: media.size_bytes,
        status: match media.status {
            StatusMedia::Pending => "pending".to_owned(),
            StatusMedia::Ready => "ready".to_owned(),
            StatusMedia::ThumbnailQueued => "thumbnail_queued".to_owned(),
        },
        thumbnail_key: media.thumbnail_key.clone(),
    }
}

/// Presign unggah: validasi domain, tulis baris `pending`, lalu presign lewat
/// kontrak penyimpanan (ukuran ikut ditandatangani adaptor nyata). Bila
/// presign gagal, baris pending dihapus agar tak menumpuk yatim.
pub async fn presign_upload(
    penyimpan: &dyn Penyimpan,
    aktor_id: u64,
    peran: &str,
    masuk: PresignMasuk,
) -> HasilProses<PresignDto> {
    let jenis = match jenis_dari(&masuk.kind) {
        HasilProses::Sukses(jenis) => jenis,
        HasilProses::DenganPeringatan { nilai, .. } => nilai,
        HasilProses::Gagal(g) => return gagal(g),
    };
    let siap = match domain::validasi_presign(peran, jenis, &masuk.filename, &masuk.content_type, masuk.size_bytes) {
        Ok(siap) => siap,
        Err(g) => return gagal(g),
    };
    let key = domain::pola_key(siap.jenis, &laravel::str::uuid().to_string(), &siap.ekstensi);
    let baris = match create!(Media {
        key: key.clone(),
        kind: JenisMedia::from_domain(siap.jenis),
        mime: masuk.content_type.clone(),
        size_bytes: masuk.size_bytes,
        owner_user_id: Some(aktor_id),
        course_id: masuk.course_id,
        attachment_ref: masuk.attachment_ref.clone(),
        thumbnail_key: None::<String>,
        status: StatusMedia::Pending,
    })
    .await
    {
        Ok(baris) => baris,
        Err(e) => return gagal(sistem(e)),
    };
    let ttl = ttl_dari_section(
        laravel::config().section::<Penyimpanan>().upload_ttl_sec,
        domain::TTL_UNGGAH_DTK,
    );
    match penyimpan
        .presign_upload(&key, &masuk.content_type, masuk.size_bytes, ttl)
        .await
    {
        Ok(tautan) => HasilProses::Sukses(PresignDto {
            key,
            url: tautan.url,
            expires_in: tautan.kedaluwarsa_dtk,
            kind: siap.jenis.sebagai_str().to_owned(),
        }),
        Err(g) => {
            let _ = baris.delete().await;
            gagal(g)
        }
    }
}

/// Konfirmasi unggahan selesai: baris harus milik aktor (atau admin), objek
/// harus ada di penyimpanan, lalu status menjadi `ready` dengan ukuran nyata.
pub async fn complete(
    penyimpan: &dyn Penyimpan,
    aktor_id: u64,
    peran: &str,
    key: &str,
    ukuran_dinyatakan: Option<u64>,
) -> HasilProses<MediaDto> {
    let mut baris = match cari_media(key).await {
        Ok(baris) => baris,
        Err(g) => return gagal(g),
    };
    let pemilik = baris.owner_user_id == Some(aktor_id);
    if !pemilik && peran != PERAN_ADMIN {
        return gagal(Galat::baru(
            JenisGalat::TidakBerizin,
            "Anda tidak berhak menyelesaikan unggahan ini",
        ));
    }
    let kepala = match penyimpan.head(key).await {
        Ok(kepala) => kepala,
        Err(g) => return gagal(g),
    };
    let Some(kepala) = kepala else {
        return gagal(Galat::baru(JenisGalat::TidakAda, "Objek belum terunggah"));
    };
    if !domain::ukuran_nyata_sah(
        domain::JenisMedia::dari_str(baris.kind.sebagai_str()).unwrap_or(domain::JenisMedia::Image),
        kepala.ukuran_bytes,
    ) {
        return gagal(Galat::baru(
            JenisGalat::TidakValid,
            "Ukuran objek terunggah tidak sah untuk jenis ini",
        ));
    }
    let _ = ukuran_dinyatakan;
    let mime_baru = kepala.mime.clone().unwrap_or_else(|| baris.mime.clone());
    if let Err(e) = update!(baris {
        size_bytes: kepala.ukuran_bytes,
        mime: mime_baru,
        status: StatusMedia::Ready,
    })
    .await
    {
        return gagal(sistem(e));
    }
    HasilProses::Sukses(dto_dari(&baris))
}

/// Presign playback: cek matriks otorisasi domain atas relasi pemanggil
/// (ditambah kepemilikan dari baris media), baru presign lewat kontrak.
pub async fn playback_url(
    penyimpan: &dyn Penyimpan,
    aktor_id: u64,
    peran: &str,
    key: &str,
    relasi: &KonteksRelasi,
) -> HasilProses<PlaybackDto> {
    if !domain::key_playback_valid(key) {
        return gagal(Galat::baru(JenisGalat::TidakValid, "Key tidak valid"));
    }
    let jenis = domain::JenisMedia::dari_key(key);
    let baris = match Media::first_where(Media::key.eq(key.to_owned())).await {
        Ok(baris) => baris,
        Err(e) => return gagal(sistem(e)),
    };
    let pemilik_media = baris
        .as_ref()
        .and_then(|b| b.owner_user_id)
        .is_some_and(|pemilik| pemilik == aktor_id);
    // Relasi course dari baris media (API publik katalog/belajar): handler
    // meneruskan konteks kosong, jadi tanpa penurunan ini peserta course
    // selalu tertolak pada cabang video/material/attachment.
    let mut relasi_efektif = relasi.clone();
    if let Some(course_id) = baris.as_ref().and_then(|b| b.course_id) {
        match Course::find(course_id).await {
            Ok(Some(course)) => {
                relasi_efektif.pemilik_course |= course.mentor_id == aktor_id;
                relasi_efektif.course_published |= course.status == "published";
                relasi_efektif.promo |= !course.promo_video_key.is_empty() && course.promo_video_key == key;
            }
            Ok(None) => {}
            Err(e) => return gagal(sistem(e)),
        }
        match belajar_actions::apakah_terdaftar(aktor_id, course_id).await {
            Ok(terdaftar) => relasi_efektif.terdaftar |= terdaftar,
            Err(g) => return gagal(g),
        }
    }
    let konteks = domain::KonteksPlayback {
        jenis,
        peran: peran.to_owned(),
        pemilik_media,
        pemilik_course: relasi_efektif.pemilik_course,
        terdaftar: relasi_efektif.terdaftar,
        pemilik_sertifikat: relasi_efektif.pemilik_sertifikat
            || (jenis == Some(domain::JenisMedia::Certificates) && pemilik_media),
        pemilik_lampiran: relasi_efektif.pemilik_lampiran
            || (jenis == Some(domain::JenisMedia::Attachment) && pemilik_media),
        course_published: relasi_efektif.course_published,
        promo: relasi_efektif.promo,
    };
    if !domain::boleh_playback(&konteks) {
        return gagal(Galat::baru(
            JenisGalat::TidakBerizin,
            "Anda tidak berhak mengakses berkas ini",
        ));
    }
    let ttl = ttl_dari_section(
        laravel::config().section::<Penyimpanan>().playback_ttl_sec,
        domain::TTL_PLAYBACK_DTK,
    );
    match penyimpan.presign_download(key, ttl).await {
        Ok(tautan) => HasilProses::Sukses(PlaybackDto {
            key: key.to_owned(),
            url: tautan.url,
            expires_in: tautan.kedaluwarsa_dtk,
        }),
        Err(g) => gagal(g),
    }
}

/// Isi gambar untuk rute raw publik: whitelist prefix + nama file diverifikasi
/// domain, MIME dari ekstensi, lalu bytes diambil lewat kontrak penyimpanan.
pub struct RawSiap {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

pub async fn ambil_raw(penyimpan: &dyn Penyimpan, prefix: &str, file: &str) -> HasilProses<RawSiap> {
    if !domain::key_raw_valid(prefix, file) {
        return gagal(Galat::baru(JenisGalat::TidakValid, "Nama file gambar tidak valid"));
    }
    let key = format!("{prefix}/{file}");
    let Some(mime) = domain::mime_gambar_dari_key(&key) else {
        return gagal(Galat::baru(JenisGalat::TidakValid, "Ekstensi gambar tidak dikenali"));
    };
    match penyimpan.ambil(&key).await {
        Ok(bytes) => HasilProses::Sukses(RawSiap {
            content_type: mime.to_owned(),
            bytes,
        }),
        Err(g) => gagal(g),
    }
}

/// Klaim pembuatan thumbnail (kerangka antrean): hanya mentor/admin, baris
/// thumbnail harus ada, maks 10 terantre; eksekusi job menyusul di integrasi.
/// Idempoten untuk key yang sudah terantre.
pub async fn complete_thumbnail(aktor_id: u64, peran: &str, key: &str) -> HasilProses<ThumbnailDto> {
    let _ = aktor_id;
    if !matches!(peran, PERAN_MENTOR | PERAN_ADMIN) {
        return gagal(Galat::baru(
            JenisGalat::TidakBerizin,
            "Hanya mentor atau admin yang boleh membuat thumbnail",
        ));
    }
    if !domain::key_thumbnail_valid(key) {
        return gagal(Galat::baru(JenisGalat::TidakValid, "Key thumbnail tidak valid"));
    }
    let mut baris = match cari_media(key).await {
        Ok(baris) => baris,
        Err(g) => return gagal(g),
    };
    if baris.status == StatusMedia::ThumbnailQueued
        && let Some(target) = baris.thumbnail_key.clone()
    {
        return HasilProses::Sukses(ThumbnailDto { key: target });
    }
    let terantre = match Media::query()
        .filter(Media::status.eq(StatusMedia::ThumbnailQueued))
        .count()
        .await
    {
        Ok(jumlah) => jumlah,
        Err(e) => return gagal(sistem(e)),
    };
    if !domain::boleh_masuk_antrean(terantre) {
        return gagal(Galat::baru(
            JenisGalat::Konflik,
            "Antrean thumbnail penuh. Coba lagi sebentar.",
        ));
    }
    let Some(target) = domain::thumbnail_target(key) else {
        return gagal(Galat::baru(JenisGalat::TidakValid, "Key thumbnail tidak valid"));
    };
    if let Err(e) = update!(baris {
        thumbnail_key: Some(target.clone()),
        status: StatusMedia::ThumbnailQueued,
    })
    .await
    {
        return gagal(sistem(e));
    }
    HasilProses::Sukses(ThumbnailDto { key: target })
}

/// Masukan pencatatan PDF sertifikat terbitan server.
pub struct SertifikatTerbitanMasuk {
    pub key: String,
    pub mime: String,
    pub ukuran_bytes: u64,
    pub pemilik_user_id: u64,
    pub course_id: u64,
}

/// Catat PDF sertifikat terbitan server sebagai baris media siap pakai.
/// Idempoten per key: baris yang sudah ada tidak diubah.
pub async fn catat_sertifikat(masuk: SertifikatTerbitanMasuk) -> Result<(), Galat> {
    let sudah = Media::query()
        .filter(Media::key.eq(masuk.key.clone()))
        .exists()
        .await
        .map_err(sistem)?;
    if sudah {
        return Ok(());
    }
    create!(Media {
        key: masuk.key,
        kind: JenisMedia::Certificates,
        mime: masuk.mime,
        size_bytes: masuk.ukuran_bytes,
        owner_user_id: Some(masuk.pemilik_user_id),
        course_id: Some(masuk.course_id),
        attachment_ref: None::<String>,
        thumbnail_key: None::<String>,
        status: StatusMedia::Ready,
    })
    .await
    .map_err(sistem)?;
    Ok(())
}

async fn cari_media(key: &str) -> Result<Media, Galat> {
    match Media::first_where(Media::key.eq(key.to_owned())).await {
        Ok(Some(media)) => Ok(media),
        Ok(None) => Err(Galat::baru(JenisGalat::TidakAda, "Media tidak ditemukan")),
        Err(e) => Err(sistem(e)),
    }
}
