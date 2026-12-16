use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, BalasanDiskusi, ThreadDiskusi};
use super::{pelaku, terdaftar};
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct BalasanDto {
    pub id: u64,
    pub body: String,
    pub parent_reply_id: Option<u64>,
    pub created_at: Timestamp,
    pub user_id: u64,
    pub author_name: String,
    pub author_role: String,
    pub can_delete: bool,
}

impl From<&BalasanDiskusi> for BalasanDto {
    fn from(b: &BalasanDiskusi) -> Self {
        BalasanDto {
            id: b.reply.id,
            body: b.reply.body.clone(),
            parent_reply_id: b.reply.parent_reply_id,
            created_at: b.reply.created_at,
            user_id: b.reply.user_id,
            author_name: b.author_name.clone(),
            author_role: b.author_role.clone(),
            can_delete: b.can_delete,
        }
    }
}

#[derive(Serialize)]
pub struct ThreadDto {
    pub id: u64,
    pub course_id: u64,
    pub lecture_id: Option<u64>,
    pub body: String,
    pub created_at: Timestamp,
    pub can_delete: bool,
    pub author_id: u64,
    pub author_name: String,
    pub author_role: String,
    pub replies: Vec<BalasanDto>,
}

impl From<&ThreadDiskusi> for ThreadDto {
    fn from(t: &ThreadDiskusi) -> Self {
        ThreadDto {
            id: t.thread.id,
            course_id: t.thread.course_id,
            lecture_id: t.thread.lecture_id,
            body: t.thread.body.clone(),
            created_at: t.thread.created_at,
            can_delete: t.can_delete,
            author_id: t.thread.user_id,
            author_name: t.author_name.clone(),
            author_role: t.author_role.clone(),
            replies: t.replies.iter().map(BalasanDto::from).collect(),
        }
    }
}

#[laravel::query]
pub struct HalamanQuery {
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

pub async fn mentor_unanswered(user: Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    let hasil = actions::daftar_belum_dijawab(&pelaku(&user), 50)
        .await
        .map_err(ke_galat_framework)?;
    let items: Vec<serde_json::Value> = hasil
        .items
        .iter()
        .map(|q| {
            serde_json::json!({
                "id": q.thread.id,
                "courseId": q.thread.course_id,
                "courseTitle": q.course_title,
                "lectureId": q.thread.lecture_id,
                "lectureTitle": q.lecture_title,
                "body": q.thread.body,
                "createdAt": q.thread.created_at,
                "author": { "id": q.thread.user_id, "name": q.author_name, "role": q.author_role },
                "replyCount": 0,
            })
        })
        .collect();
    Ok(Json(serde_json::json!({ "items": items, "total": hasil.total })))
}

pub async fn mentor_unanswered_count(user: Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    let count = actions::jumlah_belum_dijawab(&pelaku(&user))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "count": count })))
}

pub async fn index(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Query(query): Query<HalamanQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    let hasil = actions::daftar_thread(
        &pelaku(&user),
        course_id,
        terdaftar(user.id, course_id).await?,
        query.page.unwrap_or(1),
        query.limit.unwrap_or(20),
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": hasil.items.iter().map(ThreadDto::from).collect::<Vec<_>>(),
        "total": hasil.total,
        "page": hasil.page,
        "limit": hasil.limit,
    })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct BuatThread {
    #[validate(required, min_length(3), max_length(2000))]
    pub body: String,
    #[serde(default)]
    pub lecture_id: Option<u64>,
}

pub async fn store(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<BuatThread>,
) -> laravel::Result<Json<serde_json::Value>> {
    let created = actions::buat_thread(
        &pelaku(&user),
        course_id,
        &input.body,
        input.lecture_id,
        terdaftar(user.id, course_id).await?,
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "item": ThreadDto::from(&created) })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct BuatBalasan {
    #[validate(required, min_length(2), max_length(2000))]
    pub body: String,
    #[serde(default)]
    pub parent_reply_id: Option<u64>,
}

pub async fn store_reply(
    user: Authenticated<User>,
    Params(thread_id): Params<u64>,
    Valid(input): Valid<BuatBalasan>,
) -> laravel::Result<Json<serde_json::Value>> {
    // Akses forum diverifikasi actions dari course milik thread; status
    // peserta dari actions publik belajar (lihat mod.rs).
    let course_id = actions::kursus_dari_thread(thread_id)
        .await
        .map_err(ke_galat_framework)?;
    let thread = actions::tambah_balasan(
        &pelaku(&user),
        thread_id,
        &input.body,
        input.parent_reply_id,
        terdaftar(user.id, course_id).await?,
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "item": ThreadDto::from(&thread) })))
}

pub async fn destroy(
    user: Authenticated<User>,
    Params(thread_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let course_id = actions::kursus_dari_thread(thread_id)
        .await
        .map_err(ke_galat_framework)?;
    actions::hapus_thread(&pelaku(&user), thread_id, terdaftar(user.id, course_id).await?)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn destroy_reply(
    user: Authenticated<User>,
    Params((thread_id, reply_id)): Params<(u64, u64)>,
) -> laravel::Result<Json<serde_json::Value>> {
    let course_id = actions::kursus_dari_thread(thread_id)
        .await
        .map_err(ke_galat_framework)?;
    let thread = actions::hapus_balasan(
        &pelaku(&user),
        thread_id,
        reply_id,
        terdaftar(user.id, course_id).await?,
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "item": ThreadDto::from(&thread) })))
}
