use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

/// Jenis berkas media. Teks serialisasi wajib sama dengan [`JenisMedia`][super::super::domain::media::JenisMedia]
/// di lapisan domain (diuji di `tests/media`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum JenisMedia {
    Video,
    Thumbnail,
    #[default]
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

    /// Padanan enum model dari enum domain.
    pub fn from_domain(jenis: super::super::domain::media::JenisMedia) -> Self {
        use super::super::domain::media::JenisMedia as Domain;
        match jenis {
            Domain::Video => JenisMedia::Video,
            Domain::Thumbnail => JenisMedia::Thumbnail,
            Domain::Avatar => JenisMedia::Avatar,
            Domain::Material => JenisMedia::Material,
            Domain::Image => JenisMedia::Image,
            Domain::Attachment => JenisMedia::Attachment,
            Domain::Certificates => JenisMedia::Certificates,
        }
    }
}

/// Status hidup satu baris media.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum StatusMedia {
    /// Presign dibuat, unggahan belum dikonfirmasi.
    #[default]
    Pending,
    /// Unggahan terkonfirmasi (complete) dan boleh diakses sesuai matriks.
    Ready,
    /// Terantre untuk pembuatan thumbnail (klaim kerangka; eksekusi job menyusul).
    ThumbnailQueued,
}

/// Metadata satu objek penyimpanan (tabel `media`, tanpa padanan Mongo lama).
#[model]
pub struct Media {
    pub id: u64,
    /// Key objek unik berbentuk `<kind>/<uuid>.<ext>`.
    pub key: String,
    pub kind: JenisMedia,
    pub mime: String,
    #[default]
    pub size_bytes: u64,
    /// Pengguna pengunggah/pemilik; `None` untuk objek terbitan server lama.
    pub owner_user_id: Option<u64>,
    /// Tautan advisori ke course (tanpa FK); konteks otorisasi di domain.
    pub course_id: Option<u64>,
    /// Rujukan bebas lampiran (mis. submission) penaut objek lampiran.
    pub attachment_ref: Option<String>,
    /// Key varian thumbnail utama bila sudah diklaim/dibuat.
    pub thumbnail_key: Option<String>,
    #[default]
    pub status: StatusMedia,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(Media)]
pub struct MediaFactory;

impl MediaFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Media> {
        create!(Media {
            key: format!("image/{}.png", fake.unique().word()),
            kind: JenisMedia::Image,
            mime: "image/png".to_owned(),
        })
    }
}
