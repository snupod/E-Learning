use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, UlasanDto as UlasanAction};
use super::{pelaku, terdaftar};
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct UlasanDto {
    pub id: u64,
    pub course_id: u64,
    pub user_id: u64,
    pub rating: i64,
    pub review: Option<String>,
    pub created_at: Timestamp,
    pub author_name: String,
    pub mentor_reply: Option<String>,
    pub replied_at: Option<Timestamp>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub course_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub course_slug: Option<String>,
}

fn kosong_jadi_none(teks: &str) -> Option<String> {
    if teks.is_empty() { None } else { Some(teks.to_owned()) }
}

impl From<&UlasanAction> for UlasanDto {
    fn from(u: &UlasanAction) -> Self {
        UlasanDto {
            id: u.ulasan.id,
            course_id: u.ulasan.course_id,
            user_id: u.ulasan.user_id,
            rating: u.ulasan.rating,
            review: kosong_jadi_none(&u.ulasan.review),
            created_at: u.ulasan.created_at,
            author_name: u.author_name.clone(),
            mentor_reply: kosong_jadi_none(&u.ulasan.mentor_reply),
            replied_at: u.ulasan.replied_at,
            course_title: u.course_title.clone(),
            course_slug: u.course_slug.clone(),
        }
    }
}

#[laravel::query]
pub struct HalamanQuery {
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct BuatUlasan {
    pub course_id: u64,
    pub rating: i64,
    #[serde(default)]
    #[validate(max_length(1000))]
    pub review: Option<String>,
}

pub async fn upsert(user: Authenticated<User>, Valid(input): Valid<BuatUlasan>) -> laravel::Result<Json<UlasanDto>> {
    let dto = actions::simpan_ulasan(
        &pelaku(&user),
        input.course_id,
        input.rating,
        input.review.as_deref(),
        terdaftar(user.id, input.course_id).await?,
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(UlasanDto::from(&dto)))
}

pub async fn index_course(
    Params(course_id): Params<u64>,
    Query(query): Query<HalamanQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    let hasil = actions::daftar_ulasan_kursus(course_id, query.page.unwrap_or(1), query.limit.unwrap_or(20))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": hasil.items.iter().map(UlasanDto::from).collect::<Vec<_>>(),
        "total": hasil.total,
        "page": hasil.page,
        "limit": hasil.limit,
    })))
}

pub async fn mine(user: Authenticated<User>) -> laravel::Result<Json<Vec<UlasanDto>>> {
    let rows = actions::daftar_ulasan_saya(&pelaku(&user))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(rows.iter().map(UlasanDto::from).collect()))
}

pub async fn mentor(
    user: Authenticated<User>,
    Query(query): Query<HalamanQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    let hasil = actions::daftar_ulasan_mentor(&pelaku(&user), query.page.unwrap_or(1), query.limit.unwrap_or(20))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": hasil.items.iter().map(UlasanDto::from).collect::<Vec<_>>(),
        "total": hasil.total,
        "page": hasil.page,
        "limit": hasil.limit,
    })))
}

pub async fn destroy(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    actions::hapus_ulasan(&pelaku(&user), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct BalasUlasan {
    #[validate(required, min_length(1), max_length(1000))]
    pub reply: String,
}

pub async fn reply_action(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<BalasUlasan>,
) -> laravel::Result<Json<UlasanDto>> {
    let dto = actions::balas_ulasan(&pelaku(&user), id, &input.reply)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(UlasanDto::from(&dto)))
}
