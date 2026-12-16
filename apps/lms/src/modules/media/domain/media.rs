//! Kebijakan media murni (port dari `media.schemas.ts` + `media.service.ts` lama):
//! jenis beserta MIME/ukuran maks, siapa boleh presign per peran, pola key,
//! matriks otorisasi playback, TTL presign, antrean thumbnail, dan whitelist raw.

use crate::kernel::galat::{Galat, JenisGalat};
use crate::modules::identitas::domain::akun::{PERAN_ADMIN, PERAN_MENTOR, PERAN_SISWA};

/// TTL presign unggah dalam detik (port `s3.uploadUrlTtlSec` bawaan lama 900).
pub const TTL_UNGGAH_DTK: u64 = 900;
/// TTL presign playback dalam detik (port `s3.playbackUrlTtlSec` bawaan lama 3600).
pub const TTL_PLAYBACK_DTK: u64 = 3600;
/// Pekerjaan thumbnail yang boleh terantre sekaligus (port batas in-memory lama 10).
pub const MAKS_ANTRIAN_THUMBNAIL: u64 = 10;
/// Ukuran unggah maksimum global pada skema lama: 600 MB.
pub const UKURAN_MAKS_GLOBAL: u64 = 600 * 1024 * 1024;

/// Jenis berkas media. Teksnya adalah prefix key dan nilai kolom `kind`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum JenisMedia {
    Video,
    Thumbnail,
    Avatar,
    Material,
    Image,
    Attachment,
    Certificates,
}

impl JenisMedia {
    /// Teks jenis di key/kolom (`"video"`, `"certificates"`, dst.).
    pub fn sebagai_str(&self) -> &'static str {
        match self {
            JenisMedia::Video => "video",
            JenisMedia::Thumbnail => "thumbnail",
            JenisMedia::Avatar => "avatar",
            JenisMedia::Material => "material",
            JenisMedia::Image => "image",
            JenisMedia::Attachment => "attachment",
            JenisMedia::Certificates => "certificates",
        }
    }

    /// Jenis dari teksnya (prefix key); teks asing menjadi `None`.
    pub fn dari_str(teks: &str) -> Option<Self> {
        Some(match teks {
            "video" => JenisMedia::Video,
            "thumbnail" => JenisMedia::Thumbnail,
            "avatar" => JenisMedia::Avatar,
            "material" => JenisMedia::Material,
            "image" => JenisMedia::Image,
            "attachment" => JenisMedia::Attachment,
            "certificates" => JenisMedia::Certificates,
            _ => return None,
        })
    }

    /// Jenis dari prefix key (bagian sebelum `/` pertama).
    pub fn dari_key(key: &str) -> Option<Self> {
        JenisMedia::dari_str(key.split('/').next()?)
    }

    /// Boleh dibuat lewat presign unggah? `certificates` hanya diterbitkan
    /// server (pdfKey `certificates/<kode>.pdf`), bukan unggahan pengguna.
    pub fn boleh_presign(&self) -> bool {
        !matches!(self, JenisMedia::Certificates)
    }
}

/// Kebijakan satu jenis untuk presign unggah (port `MEDIA_POLICIES` lama).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct KebijakanJenis {
    pub jenis: JenisMedia,
    pub mimes: &'static [&'static str],
    pub maks_bytes: u64,
}

/// Kebijakan presign per jenis (hanya jenis yang bisa diunggah pengguna).
pub const KEBIJAKAN: [KebijakanJenis; 6] = [
    KebijakanJenis {
        jenis: JenisMedia::Video,
        mimes: &["video/mp4", "video/webm", "video/quicktime"],
        maks_bytes: 600 * 1024 * 1024,
    },
    KebijakanJenis {
        jenis: JenisMedia::Thumbnail,
        mimes: &["image/jpeg", "image/png", "image/webp"],
        maks_bytes: 5 * 1024 * 1024,
    },
    KebijakanJenis {
        jenis: JenisMedia::Avatar,
        mimes: &["image/jpeg", "image/png", "image/webp"],
        maks_bytes: 2 * 1024 * 1024,
    },
    KebijakanJenis {
        jenis: JenisMedia::Material,
        mimes: &["application/pdf", "application/zip"],
        maks_bytes: 30 * 1024 * 1024,
    },
    KebijakanJenis {
        jenis: JenisMedia::Image,
        mimes: &["image/jpeg", "image/png", "image/webp", "image/gif"],
        maks_bytes: 5 * 1024 * 1024,
    },
    KebijakanJenis {
        jenis: JenisMedia::Attachment,
        mimes: &[
            "application/pdf",
            "application/zip",
            "image/jpeg",
            "image/png",
            "image/webp",
        ],
        maks_bytes: 20 * 1024 * 1024,
    },
];

/// Kebijakan presign satu jenis; `None` untuk `certificates`.
pub fn kebijakan(jenis: JenisMedia) -> Option<&'static KebijakanJenis> {
    KEBIJAKAN.iter().find(|k| k.jenis == jenis)
}

/// Siapa boleh presign untuk jenis ini? Peran adalah teks modul identitas.
///
/// Perilaku lama: siswa hanya `avatar` dan `attachment`; mentor/admin semua
/// jenis yang bisa diunggah. Peran tak dikenal selalu ditolak.
pub fn boleh_presign(peran: &str, jenis: JenisMedia) -> bool {
    if !jenis.boleh_presign() {
        return false;
    }
    match peran {
        PERAN_SISWA => matches!(jenis, JenisMedia::Avatar | JenisMedia::Attachment),
        PERAN_MENTOR | PERAN_ADMIN => true,
        _ => false,
    }
}

/// Ekstensi berkas dari nama dan MIME yang diizinkan jenisnya (port persis
/// `extensionOf` lama: huruf kecil alfanumerik, `jpeg` menjadi `jpg`, lalu
/// harus termasuk ekstensi MIME yang diizinkan).
pub fn ekstensi_dari(filename: &str, jenis: JenisMedia) -> Option<String> {
    let kebijakan = kebijakan(jenis)?;
    let mentah: String = filename
        .rsplit('.')
        .next()?
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    let ext = if mentah == "jpeg" { "jpg" } else { mentah.as_str() };
    let mut kandidat = kebijakan
        .mimes
        .iter()
        .filter_map(|mime| ekstensi_mime_yang_dikenal(mime));
    kandidat.any(|kandidat| kandidat == ext).then(|| ext.to_owned())
}

/// Peta MIME ke ekstensi kanonis (port `mimeToExt` lama).
fn ekstensi_mime_yang_dikenal(mime: &str) -> Option<&'static str> {
    Some(match mime {
        "video/mp4" => "mp4",
        "video/webm" => "webm",
        "video/quicktime" => "mov",
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp",
        "image/gif" => "gif",
        "application/pdf" => "pdf",
        "application/zip" => "zip",
        _ => return None,
    })
}

/// Hasil validasi presign siap dipakai: jenis dan ekstensi terpilih.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PresignSiap {
    pub jenis: JenisMedia,
    pub ekstensi: String,
}

/// Validasi presign unggah dengan urutan dan pesan lama: peran, MIME, ukuran,
/// lalu ekstensi.
pub fn validasi_presign(
    peran: &str,
    jenis: JenisMedia,
    filename: &str,
    content_type: &str,
    ukuran_bytes: u64,
) -> Result<PresignSiap, Galat> {
    if !boleh_presign(peran, jenis) {
        return Err(Galat::baru(
            JenisGalat::TidakBerizin,
            "Hanya mentor atau admin yang boleh unggah media course",
        ));
    }
    let kebijakan = kebijakan(jenis).expect("jenis yang boleh presign selalu berkebijakan");
    if !kebijakan.mimes.contains(&content_type) {
        return Err(Galat::baru(
            JenisGalat::TidakValid,
            format!("Tipe file {content_type} tidak diizinkan untuk {}", jenis.sebagai_str()),
        ));
    }
    if ukuran_bytes == 0 {
        return Err(Galat::baru(JenisGalat::TidakValid, "Ukuran file minimal 1 bita"));
    }
    if ukuran_bytes > kebijakan.maks_bytes {
        return Err(Galat::baru(
            JenisGalat::TidakValid,
            format!(
                "Ukuran maksimal {} adalah {} MB",
                jenis.sebagai_str(),
                kebijakan.maks_bytes / (1024 * 1024)
            ),
        ));
    }
    let ekstensi = ekstensi_dari(filename, jenis)
        .ok_or_else(|| Galat::baru(JenisGalat::TidakValid, "Ekstensi file tidak dikenali"))?;
    Ok(PresignSiap { jenis, ekstensi })
}

/// Pola key objek: `<kind>/<uuid>.<ext>` (port generator lama; uuid dari pemanggil).
pub fn pola_key(jenis: JenisMedia, uuid: &str, ekstensi: &str) -> String {
    format!("{}/{uuid}.{ekstensi}", jenis.sebagai_str())
}

/// Key playback bahasa lama valid? Port regex skema playback lama:
/// prefix dari daftar playback (tanpa `image`) lalu satu segmen nama berkas
/// berkarakter `[A-Za-z0-9._-]` yang diawal alfanumerik.
pub fn key_playback_valid(key: &str) -> bool {
    let Some((prefix, nama)) = key.split_once('/') else {
        return false;
    };
    let prefix_valid = matches!(
        prefix,
        "video" | "thumbnail" | "avatar" | "certificates" | "material" | "attachment"
    );
    prefix_valid && nama_file_valid(nama)
}

fn nama_file_valid(nama: &str) -> bool {
    let mut karakter = nama.chars();
    matches!(karakter.next(), Some(awal) if awal.is_ascii_alphanumeric())
        && nama
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

/// Relasi pengguna terhadap satu objek untuk matriks playback. Pemanggil
/// (integrasi katalog/belajar) mengisi yang butuh tabel modul lain; modul
/// media sendiri mengisi bagian dari tabelnya (pemilik dari kolom pemilik).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct KonteksPlayback {
    /// Jenis dari prefix key; `None` bila prefix tak dikenal.
    pub jenis: Option<JenisMedia>,
    /// Teks peran pengguna (konstanta modul identitas).
    pub peran: String,
    /// Pengguna adalah pemilik objek (kolom pemilik baris media / submission).
    pub pemilik_media: bool,
    /// Pengguna adalah mentor pemilik course objek itu.
    pub pemilik_course: bool,
    /// Pengguna terdaftar (enrolled) pada course objek itu.
    pub terdaftar: bool,
    /// Pengguna adalah pemilik sertifikat (khusus `certificates`).
    pub pemilik_sertifikat: bool,
    /// Pengguna adalah pemilik lampiran tugas (siswa pemilik submission).
    /// Enrolled saja tidak cukup; cabang assignment lama tidak ditiru.
    pub pemilik_lampiran: bool,
    /// Course objek itu sudah `published` (relevan untuk video promo).
    pub course_published: bool,
    /// Objek adalah video promo course, bukan materi lecture.
    pub promo: bool,
}

/// Matriks otorisasi playback (port `authorizePlayback` lama):
/// admin selalu boleh; avatar/thumbnail/image publik bagi pengguna yang sudah masuk;
/// certificates hanya pemilik sertifikat atau mentor course; video/material
/// hanya pemilik course atau terdaftar (promo: pemilik course atau course
/// published); attachment hanya pemilik lampiran atau mentor course.
pub fn boleh_playback(konteks: &KonteksPlayback) -> bool {
    if konteks.peran == PERAN_ADMIN {
        return true;
    }
    match konteks.jenis {
        None => false,
        Some(JenisMedia::Avatar | JenisMedia::Thumbnail | JenisMedia::Image) => true,
        Some(JenisMedia::Certificates) => konteks.pemilik_sertifikat || konteks.pemilik_course,
        Some(JenisMedia::Video | JenisMedia::Material) => {
            if konteks.promo {
                konteks.pemilik_course || konteks.course_published
            } else {
                konteks.pemilik_course || konteks.terdaftar
            }
        }
        Some(JenisMedia::Attachment) => konteks.pemilik_lampiran || konteks.pemilik_course,
    }
}

/// Key thumbnail sah untuk complete-thumbnail lama: `thumbnail/<36 karakter
/// heksadesimal-strip>.<png|jpg|jpeg|webp>`.
pub fn key_thumbnail_valid(key: &str) -> bool {
    let Some(nama) = key.strip_prefix("thumbnail/") else {
        return false;
    };
    let Some((uuid, ext)) = nama.rsplit_once('.') else {
        return false;
    };
    uuid.chars().count() == 36
        && uuid.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
        && matches!(ext, "png" | "jpg" | "jpeg" | "webp")
}

/// Key varian utama yang dihasilkan thumbnail: `<dasar>_640.webp`
/// (tanpa ekstensi asal) — sama dengan nilai balik `completeThumbnail` lama.
pub fn thumbnail_target(key: &str) -> Option<String> {
    let dasar = key.rsplit_once('.')?.0;
    Some(format!("{dasar}_640.webp"))
}

/// Bolehkah pekerjaan thumbnail masuk antrean? Port batas lama: maks 10
/// pekerjaan terantre (kini dihitung dari baris berstatus antrean).
pub fn boleh_masuk_antrean(jumlah_terantre: u64) -> bool {
    jumlah_terantre < MAKS_ANTRIAN_THUMBNAIL
}

/// Prefix gambar publik untuk rute raw lama.
pub const PREFIX_RAW_PUBLIK: [&str; 3] = ["image", "thumbnail", "avatar"];

/// Prefix raw publik? (whitelist port `@ZParam` lama).
pub fn prefix_raw_valid(prefix: &str) -> bool {
    PREFIX_RAW_PUBLIK.contains(&prefix)
}

/// Key raw publik sah: prefix whitelist + nama file gambar lama
/// (`^[A-Za-z0-9][A-Za-z0-9._-]*$`, tanpa segmen `..`).
pub fn key_raw_valid(prefix: &str, file: &str) -> bool {
    prefix_raw_valid(prefix) && nama_file_valid(file) && !file.contains("..")
}

/// MIME gambar dari ekstensi key (port `streamImage` lama).
pub fn mime_gambar_dari_key(key: &str) -> Option<&'static str> {
    let ext = key.rsplit('.').next()?.to_lowercase();
    Some(match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        _ => return None,
    })
}

/// Ukuran terunggah-nyata sah untuk jenisnya saat konfirmasi complete:
/// tidak kosong dan tidak melebihi kebijakan jenis.
pub fn ukuran_nyata_sah(jenis: JenisMedia, ukuran_bytes: u64) -> bool {
    match kebijakan(jenis) {
        Some(k) => ukuran_bytes > 0 && ukuran_bytes <= k.maks_bytes,
        // certificates diterbitkan server; ukuran nyata apa adanya diterima.
        None => ukuran_bytes > 0,
    }
}
