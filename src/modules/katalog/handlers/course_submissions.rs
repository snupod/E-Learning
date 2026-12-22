use laravel::prelude::*;

use super::super::actions;
use super::super::handlers::pelaku;
use super::super::models::{Course, CoursePolicy};
use super::pastikan_kepemilikan_kursus;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

fn status_json(course: &Course) -> serde_json::Value {
    serde_json::json!({ "status": course.status })
}

pub async fn submit(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let course = actions::ajukan_review(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(status_json(&course)))
}

pub async fn unpublish(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let course = actions::tarik_terbit(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(status_json(&course)))
}

pub async fn archive(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let course = actions::arsipkan(&pelaku(&me), id).await.map_err(ke_galat_framework)?;
    Ok(Json(status_json(&course)))
}

pub async fn unarchive(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let course = actions::batal_arsip(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(status_json(&course)))
}

pub async fn duplicate(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_kursus(&me, id, CoursePolicy::duplicate).await?;
    let course = actions::duplikat_kursus(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "id": course.id,
        "slug": course.slug,
        "status": course.status,
    })))
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

pub async fn approve(_user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    actions::setujui_kursus(id).await.map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct TolakMasuk {
    #[validate(required, min_length(5), max_length(500))]
    pub note: String,
}

pub async fn reject(
    _user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<TolakMasuk>,
) -> laravel::Result<Json<serde_json::Value>> {
    actions::tolak_kursus(id, &input.note)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UnggulanMasuk {
    #[validate(required)]
    pub featured: bool,
}

pub async fn featured(
    _user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UnggulanMasuk>,
) -> laravel::Result<Json<serde_json::Value>> {
    actions::tandai_unggulan(id, input.featured)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}
