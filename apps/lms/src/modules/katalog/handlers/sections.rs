use laravel::prelude::*;
use laravel::validation::Sometimes;
use serde::Serialize;

use super::super::actions;
use super::super::handlers::pelaku;
use super::super::models::{Section, SubSection};
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct BabDto {
    pub id: u64,
    pub title: String,
    pub order: i64,
}

impl From<&Section> for BabDto {
    fn from(s: &Section) -> Self {
        BabDto {
            id: s.id,
            title: s.title.clone(),
            order: s.order,
        }
    }
}

#[derive(Serialize)]
pub struct SubBabDto {
    pub id: u64,
    pub title: String,
    pub order: i64,
}

impl From<&SubSection> for SubBabDto {
    fn from(s: &SubSection) -> Self {
        SubBabDto {
            id: s.id,
            title: s.title.clone(),
            order: s.order,
        }
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanBab {
    #[validate(required, min_length(2), max_length(120))]
    pub title: String,
    #[validate(min_value(0))]
    pub order: Option<i64>,
}

pub async fn store(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<SimpanBab>,
) -> laravel::Result<Json<BabDto>> {
    let Authenticated(me) = user;
    let section = actions::buat_section(&pelaku(&me), course_id, &input.title, input.order)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(BabDto::from(&section)))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahBab {
    #[validate(min_length(2), max_length(120))]
    pub title: Sometimes<String>,
    #[validate(min_value(0))]
    pub order: Sometimes<i64>,
}

pub async fn update(
    user: Authenticated<User>,
    Params(section_id): Params<u64>,
    Valid(input): Valid<UbahBab>,
) -> laravel::Result<Json<BabDto>> {
    let Authenticated(me) = user;
    let section = actions::ubah_section(
        &pelaku(&me),
        section_id,
        input.title.present().map(String::as_str),
        input.order.present().copied(),
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(BabDto::from(&section)))
}

pub async fn destroy(
    user: Authenticated<User>,
    Params(section_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    actions::hapus_section(&pelaku(&me), section_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn subsections_store(
    user: Authenticated<User>,
    Params(section_id): Params<u64>,
    Valid(input): Valid<SimpanBab>,
) -> laravel::Result<Json<SubBabDto>> {
    let Authenticated(me) = user;
    let sub = actions::buat_subsection(&pelaku(&me), section_id, &input.title, input.order)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(SubBabDto::from(&sub)))
}

pub async fn subsections_update(
    user: Authenticated<User>,
    Params(subsection_id): Params<u64>,
    Valid(input): Valid<UbahBab>,
) -> laravel::Result<Json<SubBabDto>> {
    let Authenticated(me) = user;
    let sub = actions::ubah_subsection(
        &pelaku(&me),
        subsection_id,
        input.title.present().map(String::as_str),
        input.order.present().copied(),
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(SubBabDto::from(&sub)))
}

pub async fn subsections_destroy(
    user: Authenticated<User>,
    Params(subsection_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    actions::hapus_subsection(&pelaku(&me), subsection_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}
