use laravel::http::sse::EventStream;
use laravel::prelude::*;
use laravel::task;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions;
use super::super::domain::{PERIKSA_STREAM_DETIK, jatuh_tempo_ping};
use super::super::models::{Notification, RefNotifikasi};
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct NotifikasiDto {
    pub id: u64,
    pub user_id: u64,
    #[serde(rename = "type")]
    pub notifikasi_type: String,
    pub title: String,
    pub body: Option<String>,
    #[serde(rename = "ref", skip_serializing_if = "Option::is_none")]
    pub ref_notif: Option<RefNotifikasi>,
    pub read_at: Option<Timestamp>,
    pub created_at: Timestamp,
}

fn dto(n: &Notification) -> NotifikasiDto {
    NotifikasiDto {
        id: n.id,
        user_id: n.user_id,
        notifikasi_type: n.notifikasi_type.clone(),
        title: n.title.clone(),
        body: if n.body.is_empty() { None } else { Some(n.body.clone()) },
        ref_notif: n.ref_.as_ref().map(|j| j.0.clone()),
        read_at: n.read_at,
        created_at: n.created_at,
    }
}

#[laravel::query]
pub struct DaftarQuery {
    pub page: Option<u64>,
    pub limit: Option<u64>,
    pub unread_only: Option<String>,
}

fn bool_query(teks: &Option<String>) -> bool {
    matches!(teks.as_deref(), Some("true") | Some("1"))
}

pub async fn index(
    user: Authenticated<User>,
    Query(query): Query<DaftarQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    let hasil = actions::daftar_notifikasi(
        user.id,
        query.page.unwrap_or(1),
        query.limit.unwrap_or(20),
        bool_query(&query.unread_only),
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": hasil.items.iter().map(dto).collect::<Vec<_>>(),
        "total": hasil.total,
        "unreadCount": hasil.unread_count,
        "page": hasil.page,
        "limit": hasil.limit,
    })))
}

pub async fn unread_count(user: Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    let count = actions::jumlah_belum_dibaca(user.id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "count": count })))
}

pub async fn mark_read(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    actions::tandai_dibaca(user.id, id).await.map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn mark_all_read(user: Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    actions::tandai_semua_dibaca(user.id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn destroy(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    actions::hapus_notifikasi(user.id, id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

/// Stream SSE: kirim `ready` segera, lalu polling basis data tiap
/// `PERIKSA_STREAM_DETIK`. Notifikasi baru dikirim sebagai
/// `{type:"notification", item}`; ping keepalive `{type:"ping"}` tiap
/// 25 detik diam (irama layanan lama). Peristiwa baca/hapus lama tidak
/// dipush di sini; klien menyegarkan dari polling daftar biasa.
pub async fn stream(user: Authenticated<User>) -> EventStream {
    let user_id = user.id;
    EventStream::channel(async move |sender| {
        sender.send(Json(serde_json::json!({ "type": "ready" }))).await?;
        let mut kursor = actions::id_notifikasi_terbaru(user_id)
            .await
            .map_err(ke_galat_framework)?;
        let mut diam: u64 = 0;
        loop {
            task::sleep(std::time::Duration::from_secs(PERIKSA_STREAM_DETIK)).await;
            diam += PERIKSA_STREAM_DETIK;
            let baru = actions::notifikasi_sejak(user_id, kursor, 50)
                .await
                .map_err(ke_galat_framework)?;
            if baru.is_empty() {
                if jatuh_tempo_ping(diam) {
                    sender.send(Json(serde_json::json!({ "type": "ping" }))).await?;
                    diam = 0;
                }
            } else {
                for notif in &baru {
                    sender
                        .send(Json(serde_json::json!({
                            "type": "notification",
                            "item": dto(notif),
                        })))
                        .await?;
                    kursor = notif.id;
                }
                diam = 0;
            }
        }
    })
}
