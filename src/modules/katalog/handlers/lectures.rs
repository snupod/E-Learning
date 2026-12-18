use laravel::prelude::*;
use laravel::validation::Sometimes;
use serde::Serialize;

use super::super::actions;
use super::super::domain::JenisLecture;
use super::super::handlers::pelaku;
use super::super::models::Lecture;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct LectureDto {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub sub_section_id: Option<u64>,
    pub video_key: String,
    pub duration_sec: i64,
}

impl From<&Lecture> for LectureDto {
    fn from(l: &Lecture) -> Self {
        LectureDto {
            id: l.id,
            title: l.title.clone(),
            lecture_type: l.lecture_type.clone(),
            order: l.order,
            sub_section_id: l.sub_section_id,
            video_key: l.video_key.clone(),
            duration_sec: l.duration_sec,
        }
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanLecture {
    #[validate(required, min_length(2), max_length(160))]
    pub title: String,
    #[serde(rename = "type", default)]
    #[validate(one_of(["video", "article", "quiz", "file", "discussion"]))]
    pub lecture_type: Option<String>,
    pub sub_section_id: Option<u64>,
    #[validate(max_length(60000))]
    pub content_body: Option<String>,
    #[validate(max_length(255))]
    pub video_key: Option<String>,
    #[validate(max_length(255))]
    pub material_key: Option<String>,
    #[validate(max_length(180))]
    pub material_name: Option<String>,
    pub material_downloadable: Option<bool>,
    #[validate(min_value(0), max_value(43200))]
    pub duration_sec: Option<i64>,
    pub is_preview: Option<bool>,
    #[validate(min_value(0))]
    pub order: Option<i64>,
}

pub async fn store(
    user: Authenticated<User>,
    Params(section_id): Params<u64>,
    Valid(input): Valid<SimpanLecture>,
) -> laravel::Result<Json<LectureDto>> {
    let Authenticated(me) = user;
    let lecture = actions::buat_lecture(
        &pelaku(&me),
        section_id,
        actions::LectureBaru {
            title: input.title,
            jenis: input
                .lecture_type
                .as_deref()
                .and_then(JenisLecture::dari_str)
                .unwrap_or(JenisLecture::Video),
            sub_section_id: input.sub_section_id,
            content_body: input.content_body,
            video_key: input.video_key.unwrap_or_default(),
            material_key: input.material_key.unwrap_or_default(),
            material_name: input.material_name,
            material_downloadable: input.material_downloadable.unwrap_or(false),
            duration_sec: input.duration_sec.unwrap_or(0),
            is_preview: input.is_preview.unwrap_or(false),
            order: input.order,
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(LectureDto::from(&lecture)))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahLecture {
    #[validate(min_length(2), max_length(160))]
    pub title: Sometimes<String>,
    pub sub_section_id: Sometimes<Option<u64>>,
    #[validate(max_length(60000))]
    pub content_body: Sometimes<String>,
    #[validate(max_length(255))]
    pub video_key: Sometimes<String>,
    #[validate(max_length(255))]
    pub material_key: Sometimes<String>,
    #[validate(max_length(180))]
    pub material_name: Sometimes<String>,
    pub material_downloadable: Sometimes<bool>,
    #[validate(min_value(0), max_value(43200))]
    pub duration_sec: Sometimes<i64>,
    pub is_preview: Sometimes<bool>,
    #[validate(min_value(0))]
    pub order: Sometimes<i64>,
}

pub async fn update(
    user: Authenticated<User>,
    Params(lecture_id): Params<u64>,
    Valid(input): Valid<UbahLecture>,
) -> laravel::Result<Json<LectureDto>> {
    let Authenticated(me) = user;
    let lecture = actions::ubah_lecture(
        &pelaku(&me),
        lecture_id,
        actions::LectureTambal {
            title: input.title.present().cloned(),
            sub_section_id: if input.sub_section_id.is_missing() {
                None
            } else {
                Some(input.sub_section_id.present().copied().flatten())
            },
            content_body: input.content_body.present().cloned(),
            video_key: input.video_key.present().cloned(),
            material_key: input.material_key.present().cloned(),
            material_name: input.material_name.present().cloned(),
            material_downloadable: input.material_downloadable.present().copied(),
            duration_sec: input.duration_sec.present().copied(),
            is_preview: input.is_preview.present().copied(),
            order: input.order.present().copied(),
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(LectureDto::from(&lecture)))
}

pub async fn destroy(
    user: Authenticated<User>,
    Params(lecture_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    actions::hapus_lecture(&pelaku(&me), lecture_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}
