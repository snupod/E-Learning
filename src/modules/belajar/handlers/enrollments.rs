use std::collections::HashMap;

use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, EnrollmentDenganCourse, LaporanProgres, PesertaMentor};
use super::super::domain::SumberEnrollment;
use super::super::handlers::{pelaku, pelaku_admin};
use super::super::models::Enrollment;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::{Course, Lecture};
use crate::modules::pengaturan::actions as pengaturan_actions;
use crate::modules::pengaturan::domain::audit::AuditMasuk;

#[derive(Serialize)]
pub struct EnrollmentDetailDto {
    pub id: u64,
    pub user_id: u64,
    pub course_id: u64,
    pub source: String,
    pub progress_percent: i64,
    pub last_lecture_id: Option<u64>,
    pub completed_at: Option<Timestamp>,
    pub created_at: Timestamp,
}

fn enrollment_detail(e: &Enrollment) -> EnrollmentDetailDto {
    EnrollmentDetailDto {
        id: e.id,
        user_id: e.user_id,
        course_id: e.course_id,
        source: e.source.clone(),
        progress_percent: e.progress_percent,
        last_lecture_id: e.last_lecture_id,
        completed_at: e.completed_at,
        created_at: e.created_at,
    }
}

#[derive(Serialize)]
pub struct CourseRingkasDto {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub status: String,
    pub price: i64,
    pub currency: String,
    pub thumbnail_key: Option<String>,
    pub mentor_id: u64,
    pub lecture_count: i64,
}

#[derive(Serialize)]
pub struct EnrollmentCourseDto {
    pub enrollment: EnrollmentDetailDto,
    pub course: CourseRingkasDto,
}

#[derive(Serialize)]
pub struct DaftarEnrollmentDto {
    pub items: Vec<EnrollmentCourseDto>,
    pub total: i64,
}

fn enrollment_course(item: EnrollmentDenganCourse) -> EnrollmentCourseDto {
    EnrollmentCourseDto {
        enrollment: enrollment_detail(&item.enrollment),
        course: CourseRingkasDto {
            id: item.enrollment.course_id,
            title: item.course_title,
            slug: item.course_slug,
            status: item.course_status,
            price: item.price,
            currency: item.currency,
            thumbnail_key: if item.thumbnail_key.is_empty() {
                None
            } else {
                Some(item.thumbnail_key)
            },
            mentor_id: item.mentor_id,
            lecture_count: item.lecture_count,
        },
    }
}

#[derive(Serialize)]
pub struct ProgressDto {
    pub enrollment_id: u64,
    pub course_id: u64,
    pub done: i64,
    pub total: i64,
    pub percent: i64,
    pub completed_at: Option<Timestamp>,
}

fn progress_dto(r: &LaporanProgres) -> ProgressDto {
    ProgressDto {
        enrollment_id: r.enrollment_id,
        course_id: r.course_id,
        done: r.done,
        total: r.total,
        percent: r.percent,
        completed_at: r.completed_at,
    }
}

#[derive(Serialize)]
pub struct ProgressDetailDto {
    #[serde(flatten)]
    pub progress: ProgressDto,
    pub lecture_ids: Vec<u64>,
    pub positions: HashMap<u64, i64>,
}

#[derive(Serialize)]
pub struct PesertaDto {
    pub enrollment_id: u64,
    pub course_id: u64,
    pub course_title: String,
    pub user_id: u64,
    pub user_name: String,
    pub percent: i64,
    pub completed_at: Option<Timestamp>,
    pub enrolled_at: Timestamp,
}

fn peserta_dto(p: &PesertaMentor) -> PesertaDto {
    PesertaDto {
        enrollment_id: p.enrollment_id,
        course_id: p.course_id,
        course_title: p.course_title.clone(),
        user_id: p.user_id,
        user_name: p.user_name.clone(),
        percent: p.percent,
        completed_at: p.completed_at,
        enrolled_at: p.enrolled_at,
    }
}

#[laravel::query]
pub struct Paginasi {
    #[validate(min_value(1))]
    pub page: Option<u64>,
    #[validate(min_value(1), max_value(50))]
    pub limit: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct EnrollMasuk {
    #[validate(required, exists(Course::id))]
    pub course_id: u64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct MarkCompleteMasuk {
    #[validate(required, exists(Lecture::id))]
    pub lecture_id: u64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SavePositionMasuk {
    #[validate(required, min_value(0), max_value(43200))]
    pub position_sec: i64,
    #[serde(default)]
    #[validate(min_value(0), max_value(43200))]
    pub duration_sec: Option<i64>,
    #[serde(default)]
    pub finished: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct GrantMasuk {
    #[validate(required, exists(User::id))]
    pub user_id: u64,
    #[validate(required, exists(Course::id))]
    pub course_id: u64,
}

pub async fn enroll(
    user: Authenticated<User>,
    Valid(input): Valid<EnrollMasuk>,
) -> laravel::Result<Json<EnrollmentDetailDto>> {
    let Authenticated(me) = user;
    let created = actions::enroll(&pelaku(&me), input.course_id, SumberEnrollment::Free)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(enrollment_detail(&created)))
}

pub async fn mine(
    user: Authenticated<User>,
    Query(saringan): Query<Paginasi>,
) -> laravel::Result<Json<DaftarEnrollmentDto>> {
    let Authenticated(me) = user;
    let (rows, total) =
        actions::daftar_enrollment_saya(me.id, saringan.page.unwrap_or(1), saringan.limit.unwrap_or(20))
            .await
            .map_err(ke_galat_framework)?;
    Ok(Json(DaftarEnrollmentDto {
        items: rows.into_iter().map(enrollment_course).collect(),
        total,
    }))
}

pub async fn mentor_participants(user: Authenticated<User>) -> laravel::Result<Json<Vec<PesertaDto>>> {
    let Authenticated(me) = user;
    let rows = actions::peserta_mentor(&pelaku(&me))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(rows.iter().map(peserta_dto).collect()))
}

pub async fn show(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<EnrollmentDetailDto>> {
    let Authenticated(me) = user;
    let row = actions::enrollment_saya(me.id, course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(enrollment_detail(&row)))
}

pub async fn mark_progress(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<MarkCompleteMasuk>,
) -> laravel::Result<Json<ProgressDto>> {
    let Authenticated(me) = user;
    let report = actions::tandai_selesai(me.id, course_id, input.lecture_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(progress_dto(&report)))
}

pub async fn save_position(
    user: Authenticated<User>,
    Params((course_id, lecture_id)): Params<(u64, u64)>,
    Valid(input): Valid<SavePositionMasuk>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    actions::simpan_posisi(
        me.id,
        course_id,
        lecture_id,
        input.position_sec,
        input.duration_sec,
        input.finished,
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "saved": true })))
}

pub async fn progress(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<ProgressDetailDto>> {
    let Authenticated(me) = user;
    let report = actions::ambil_progres(me.id, course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(ProgressDetailDto {
        lecture_ids: report.lecture_ids.clone(),
        positions: report.positions.clone(),
        progress: progress_dto(&report),
    }))
}

pub async fn grant(
    user: Authenticated<User>,
    Valid(input): Valid<GrantMasuk>,
) -> laravel::Result<Json<EnrollmentDetailDto>> {
    let Authenticated(me) = user;
    let created = actions::grant_manual(&pelaku_admin(&me), input.user_id, input.course_id)
        .await
        .map_err(ke_galat_framework)?;
    // Audit lintas modul (aplikasi lama: actor admin, target enrollment pada
    // course, meta userId/courseId). Fire-and-forget: kegagalan audit ditelan
    // `catat_audit`, grant yang sudah tersimpan tidak ikut gagal.
    pengaturan_actions::catat_audit(
        AuditMasuk {
            aktor_id: me.id.to_string(),
            peran: me.role.sebagai_str().to_owned(),
            aksi: "enrollment.grant".to_owned(),
            tipe_target: "enrollment".to_owned(),
            id_target: input.course_id.to_string(),
        },
        serde_json::json!({ "userId": input.user_id, "courseId": input.course_id }),
    )
    .await;
    Ok(Json(enrollment_detail(&created)))
}
