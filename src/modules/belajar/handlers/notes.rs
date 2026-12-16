use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions;
use super::super::models::Note;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::{Course, Lecture};

#[derive(Serialize)]
pub struct CatatanDto {
    pub id: u64,
    pub course_id: u64,
    pub lecture_id: u64,
    pub body: String,
    pub updated_at: Timestamp,
}

fn catatan_dto(n: &Note) -> CatatanDto {
    CatatanDto {
        id: n.id,
        course_id: n.course_id,
        lecture_id: n.lecture_id,
        body: n.body.clone(),
        updated_at: n.updated_at,
    }
}

#[derive(Serialize)]
pub struct DaftarCatatanDto {
    pub items: Vec<CatatanDto>,
}

#[laravel::query]
pub struct CatatanSaringan {
    pub course_id: Option<u64>,
    pub lecture_id: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanCatatanMasuk {
    #[validate(required, exists(Course::id))]
    pub course_id: u64,
    #[validate(required, exists(Lecture::id))]
    pub lecture_id: u64,
    #[serde(default)]
    #[validate(max_length(10000))]
    pub body: String,
}

pub async fn mine(
    user: Authenticated<User>,
    Query(saringan): Query<CatatanSaringan>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let (Some(course_id), Some(lecture_id)) = (saringan.course_id, saringan.lecture_id) else {
        return Err(ke_galat_framework(crate::kernel::galat::Galat::baru(
            crate::kernel::galat::JenisGalat::TidakValid,
            "course_id dan lecture_id wajib diisi",
        )));
    };
    let row = actions::ambil_catatan_saya(me.id, course_id, lecture_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(match row {
        Some(note) => serde_json::to_value(catatan_dto(&note)).unwrap_or(serde_json::Value::Null),
        None => serde_json::Value::Null,
    }))
}

pub async fn upsert(
    user: Authenticated<User>,
    Valid(input): Valid<SimpanCatatanMasuk>,
) -> laravel::Result<Json<CatatanDto>> {
    let Authenticated(me) = user;
    let saved = actions::simpan_catatan(me.id, input.course_id, input.lecture_id, &input.body)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(catatan_dto(&saved)))
}

pub async fn course(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<DaftarCatatanDto>> {
    let Authenticated(me) = user;
    let rows = actions::daftar_catatan_kursus(me.id, course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(DaftarCatatanDto {
        items: rows.iter().map(catatan_dto).collect(),
    }))
}
