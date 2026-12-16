use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions;
use super::super::models::Announcement;
use super::{pelaku, penerima_pengumuman, terdaftar};
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct PengumumanDto {
    pub id: u64,
    pub course_id: u64,
    pub title: String,
    pub body: String,
    pub author_id: u64,
    pub created_at: Timestamp,
}

impl From<&Announcement> for PengumumanDto {
    fn from(a: &Announcement) -> Self {
        PengumumanDto {
            id: a.id,
            course_id: a.course_id,
            title: a.title.clone(),
            body: a.body.clone(),
            author_id: a.author_id,
            created_at: a.created_at,
        }
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct BuatPengumuman {
    #[validate(required, min_length(3), max_length(160))]
    pub title: String,
    #[validate(required, min_length(5), max_length(5000))]
    pub body: String,
}

pub async fn store_mentor(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<BuatPengumuman>,
) -> laravel::Result<Json<PengumumanDto>> {
    let penerima = penerima_pengumuman(course_id).await?;
    let created = actions::buat_pengumuman(&pelaku(&user), course_id, &input.title, &input.body, &penerima)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(PengumumanDto::from(&created)))
}

pub async fn index_mentor(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let rows = actions::daftar_pengumuman(&pelaku(&user), course_id, terdaftar(user.id, course_id).await?)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": rows.iter().map(PengumumanDto::from).collect::<Vec<_>>()
    })))
}

pub async fn index_student(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let rows = actions::daftar_pengumuman(&pelaku(&user), course_id, terdaftar(user.id, course_id).await?)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": rows.iter().map(PengumumanDto::from).collect::<Vec<_>>()
    })))
}
