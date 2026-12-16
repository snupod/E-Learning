//! Handler media: presign unggah, complete, playback, raw publik, thumbnail.

use laravel::auth::Authenticated;
use laravel::container::Inject;
use laravel::http::Response;
use laravel::prelude::*;

use super::super::actions;
use super::hasil;
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::models::User;

/// Masukan presign unggah (padanan `mediaUploadSchema` lama; aturan rinci di domain).
#[laravel::input]
#[validate(authenticated)]
pub struct PresignUnggah {
    #[validate(required)]
    pub kind: String,
    #[validate(required, max_length(180))]
    pub filename: String,
    #[validate(required, max_length(80))]
    pub content_type: String,
    pub size: u64,
    #[serde(default)]
    pub course_id: Option<u64>,
    #[serde(default)]
    pub attachment_ref: Option<String>,
}

/// Masukan complete: key objek yang baru terunggah.
#[laravel::input]
#[validate(authenticated)]
pub struct SelesaiUnggah {
    #[validate(required, max_length(255))]
    pub key: String,
    #[serde(default)]
    pub size: Option<u64>,
}

/// Masukan complete-thumbnail lama.
#[laravel::input]
#[validate(authenticated)]
pub struct SelesaiThumbnail {
    #[validate(required, max_length(255))]
    pub key: String,
}

/// Query playback lama (`?key=`).
#[laravel::query]
pub struct PlaybackQuery {
    pub key: String,
}

/// `POST /media/presign-upload` (terautentikasi).
pub async fn presign_upload(
    Authenticated(aktor): Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Valid(form): Valid<PresignUnggah>,
) -> laravel::Result<Json<actions::PresignDto>> {
    let hasil_presign = actions::presign_upload(
        &*penyimpan,
        aktor.id,
        aktor.role.sebagai_str(),
        actions::PresignMasuk {
            kind: form.kind.clone(),
            filename: form.filename.clone(),
            content_type: form.content_type.clone(),
            size_bytes: form.size,
            course_id: form.course_id,
            attachment_ref: form.attachment_ref.clone(),
        },
    )
    .await;
    Ok(Json(hasil(hasil_presign)?))
}

/// `POST /media/complete` (terautentikasi): konfirmasi ukuran/key.
pub async fn complete(
    Authenticated(aktor): Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Valid(form): Valid<SelesaiUnggah>,
) -> laravel::Result<Json<actions::MediaDto>> {
    let hasil_complete = actions::complete(&*penyimpan, aktor.id, aktor.role.sebagai_str(), &form.key, form.size).await;
    Ok(Json(hasil(hasil_complete)?))
}

/// `GET /media/playback?key=` (terautentikasi + otorisasi per matriks).
///
/// Handler meneruskan konteks kosong; actions menurunkan relasi course
/// (pemilik course/terdaftar/published/promo) dari `course_id` baris
/// media lewat API publik katalog/belajar.
pub async fn playback(
    Authenticated(aktor): Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Query(query): Query<PlaybackQuery>,
) -> laravel::Result<Json<actions::PlaybackDto>> {
    let hasil_playback = actions::playback_url(
        &*penyimpan,
        aktor.id,
        aktor.role.sebagai_str(),
        &query.key,
        &actions::KonteksRelasi::default(),
    )
    .await;
    Ok(Json(hasil(hasil_playback)?))
}

/// `POST /media/complete-thumbnail` (mentor/admin ditegakkan di actions).
pub async fn complete_thumbnail(
    Authenticated(aktor): Authenticated<User>,
    Valid(form): Valid<SelesaiThumbnail>,
) -> laravel::Result<Json<actions::ThumbnailDto>> {
    let hasil_thumbnail = actions::complete_thumbnail(aktor.id, aktor.role.sebagai_str(), &form.key).await;
    Ok(Json(hasil(hasil_thumbnail)?))
}

/// `GET /media/raw/{prefix}/{file}` publik: gambar langsung dari penyimpanan
/// (padanan `streamImage` lama, cache publik seminggu).
pub async fn raw(
    penyimpan: Inject<dyn Penyimpan>,
    Params((prefix, file)): Params<(String, String)>,
) -> laravel::Result<Response> {
    let siap = hasil(actions::ambil_raw(&*penyimpan, &prefix, &file).await)?;
    Ok(Response::new(siap.bytes)
        .with_header("content-type", &siap.content_type)
        .with_header("cache-control", "public, max-age=604800"))
}
