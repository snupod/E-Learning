//! Handler sesi AI: CRUD sesi milik sendiri + relay pesan + pesan tamu publik.

use laravel::auth::Authenticated;
use laravel::http::Request;
use laravel::prelude::*;
use laravel::validation::ValidRequest;

use super::super::actions;
use super::super::models::Lampiran;
use super::hasil;
use crate::modules::identitas::models::User;

/// Masukan buat sesi (padanan `createSessionSchema` lama).
#[laravel::input]
#[validate(authenticated)]
pub struct BuatSesi {
    #[validate(required, one_of("documents", "medical"))]
    pub tool: String,
    #[validate(max_length(120))]
    pub title: Option<String>,
}

/// Masukan ganti judul (padanan `updateSessionSchema` lama).
#[laravel::input]
#[validate(authenticated)]
pub struct GantiJudul {
    #[validate(required, min_length(1), max_length(120))]
    pub title: String,
}

/// Satu lampiran masuk: hanya nama + ukuran (batas lama 200 char / 50MB).
#[laravel::input]
pub struct LampiranMasuk {
    #[validate(required, min_length(1), max_length(200))]
    pub name: String,
    #[validate(max_value(52428800))]
    pub size: u64,
}

/// Masukan tambah pesan (padanan `appendMessageSchema` lama).
#[laravel::input]
#[validate(authenticated)]
pub struct PesanBaru {
    #[validate(required, min_length(1), max_length(8000))]
    pub text: String,
    #[validate(max_items(10))]
    pub attachments: Option<Vec<LampiranMasuk>>,
}

/// Masukan pesan tamu publik (padanan `guestMessageSchema` lama).
#[laravel::input]
#[validate(anyone)]
pub struct TamuMasuk {
    #[validate(required, min_length(3), max_length(2000))]
    pub text: String,
}

/// `GET /ai/sessions` (terautentikasi).
pub async fn daftar(Authenticated(aktor): Authenticated<User>) -> laravel::Result<Json<actions::DaftarSesiDto>> {
    Ok(Json(hasil(actions::daftar_sesi(aktor.id).await)?))
}

/// `POST /ai/sessions` (terautentikasi).
pub async fn buat(
    Authenticated(aktor): Authenticated<User>,
    Valid(form): Valid<BuatSesi>,
) -> laravel::Result<Json<actions::SesiDto>> {
    Ok(Json(hasil(
        actions::buat_sesi(
            aktor.id,
            actions::BuatSesiMasuk {
                tool: form.tool.clone(),
                title: form.title.clone(),
            },
        )
        .await,
    )?))
}

/// `GET /ai/sessions/{id}` (terautentikasi, milik sendiri).
pub async fn ambil(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<actions::SesiDto>> {
    Ok(Json(hasil(actions::ambil_sesi(aktor.id, id).await)?))
}

/// `PATCH /ai/sessions/{id}` (terautentikasi, milik sendiri).
pub async fn ganti_judul(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(form): Valid<GantiJudul>,
) -> laravel::Result<Json<actions::SesiDto>> {
    Ok(Json(hasil(actions::ganti_judul(aktor.id, id, &form.title).await)?))
}

/// `DELETE /ai/sessions/{id}` (terautentikasi, milik sendiri).
pub async fn hapus(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    Ok(Json(hasil(actions::hapus_sesi(aktor.id, id).await)?))
}

/// `DELETE /ai/sessions` (terautentikasi): hapus semua sesi milik sendiri.
pub async fn hapus_semua(Authenticated(aktor): Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    Ok(Json(hasil(actions::hapus_semua_sesi(aktor.id).await)?))
}

/// DTO balik tambah pesan (padanan balik `appendMessage` lama):
/// sesi + usage + teks asisten + rincian token + biaya.
#[derive(serde::Serialize)]
pub struct HasilPesanDto {
    pub session: actions::SesiDto,
    pub usage: actions::UsageDto,
    #[serde(rename = "assistantText")]
    pub assistant_text: String,
    pub breakdown: actions::RincianDto,
    pub cost: f64,
}

/// `POST /ai/sessions/{id}/messages` (terautentikasi): relay ke layanan AI
/// eksternal, lalu konsumsi billing hanya bila balasan sukses.
pub async fn tambah_pesan(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(form): Valid<PesanBaru>,
) -> laravel::Result<Json<HasilPesanDto>> {
    let hasil_pesan = actions::tambah_pesan(
        aktor.id,
        id,
        actions::PesanMasuk {
            text: form.text.clone(),
            attachments: form
                .attachments
                .unwrap_or_default()
                .into_iter()
                .map(|l| Lampiran {
                    name: l.name,
                    size: l.size,
                })
                .collect(),
        },
    )
    .await;
    let hasil_pesan = hasil(hasil_pesan)?;
    Ok(Json(HasilPesanDto {
        breakdown: actions::RincianDto {
            input_tokens: hasil_pesan.rincian.input,
            output_tokens: hasil_pesan.rincian.output,
            cache_tokens: hasil_pesan.rincian.cache,
            total_tokens: hasil_pesan.rincian.total(),
        },
        cost: super::super::domain::token::mikro_ke_rupiah(hasil_pesan.biaya_mikro),
        session: hasil_pesan.session,
        usage: hasil_pesan.usage,
        assistant_text: hasil_pesan.assistant_text,
    }))
}

/// `POST /ai/guest/message` (publik): tool documents, kuota 5/IP/24 jam.
pub async fn pesan_tamu(form: ValidRequest<TamuMasuk>) -> laravel::Result<Json<actions::TamuDto>> {
    let request: &Request = form.request();
    let ip = request.ip().to_string();
    Ok(Json(hasil(actions::pesan_tamu(&ip, &form.text).await)?))
}
