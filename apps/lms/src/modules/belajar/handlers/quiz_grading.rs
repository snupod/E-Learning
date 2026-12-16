use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, EsaiMenunggu, StatistikKursusKuis};
use super::super::handlers::pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct EsaiDto {
    pub prompt: String,
    pub answer: String,
}

#[derive(Serialize)]
pub struct EsaiMenungguDto {
    pub attempt_id: u64,
    pub course_id: u64,
    pub course_title: String,
    pub lecture_id: u64,
    pub lecture_title: String,
    pub user_id: u64,
    pub student_name: String,
    pub created_at: Timestamp,
    pub mcq_score: i64,
    pub essays: Vec<EsaiDto>,
}

fn esai_dto(e: &EsaiMenunggu) -> EsaiMenungguDto {
    EsaiMenungguDto {
        attempt_id: e.attempt_id,
        course_id: e.course_id,
        course_title: e.course_title.clone(),
        lecture_id: e.lecture_id,
        lecture_title: e.lecture_title.clone(),
        user_id: e.user_id,
        student_name: e.student_name.clone(),
        created_at: e.created_at,
        mcq_score: e.mcq_score,
        essays: e
            .essays
            .iter()
            .map(|x| EsaiDto {
                prompt: x.prompt.clone(),
                answer: x.answer.clone(),
            })
            .collect(),
    }
}

#[derive(Serialize)]
pub struct DaftarEsaiDto {
    pub items: Vec<EsaiMenungguDto>,
}

#[derive(Serialize)]
pub struct StatistikItemDto {
    pub lecture_id: u64,
    pub title: String,
    pub pass_score: i64,
    pub attempts: i64,
    pub passed: i64,
    pub pass_rate: i64,
    pub avg_score: i64,
    pub pending_essays: i64,
}

#[derive(Serialize)]
pub struct StatistikSummaryDto {
    pub total_attempts: i64,
    pub total_passed: i64,
    pub overall_pass_rate: i64,
    pub avg_score: i64,
}

#[derive(Serialize)]
pub struct StatistikCourseDto {
    pub id: u64,
    pub title: String,
}

#[derive(Serialize)]
pub struct StatistikDto {
    pub course: StatistikCourseDto,
    pub summary: StatistikSummaryDto,
    pub items: Vec<StatistikItemDto>,
}

fn statistik_dto(s: &StatistikKursusKuis) -> StatistikDto {
    StatistikDto {
        course: StatistikCourseDto {
            id: s.course_id,
            title: s.course_title.clone(),
        },
        summary: StatistikSummaryDto {
            total_attempts: s.total_attempts,
            total_passed: s.total_passed,
            overall_pass_rate: s.overall_pass_rate,
            avg_score: s.avg_score,
        },
        items: s
            .items
            .iter()
            .map(|i| StatistikItemDto {
                lecture_id: i.lecture_id,
                title: i.title.clone(),
                pass_score: i.pass_score,
                attempts: i.attempts,
                passed: i.passed,
                pass_rate: i.pass_rate,
                avg_score: i.avg_score,
                pending_essays: i.pending_essays,
            })
            .collect(),
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct NilaiEsaiMasuk {
    #[validate(required, min_value(0), max_value(100))]
    pub score: i64,
    #[serde(default)]
    #[validate(max_length(2000))]
    pub feedback: Option<String>,
}

#[derive(Serialize)]
pub struct HasilNilaiEsaiDto {
    pub status: String,
    pub score: i64,
    pub passed: bool,
}

pub async fn index(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Json<DaftarEsaiDto>> {
    let Authenticated(me) = user;
    let rows = actions::daftar_esai_menunggu(&pelaku(&me), course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(DaftarEsaiDto {
        items: rows.iter().map(esai_dto).collect(),
    }))
}

pub async fn stats(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Json<StatistikDto>> {
    let Authenticated(me) = user;
    let hasil = actions::statistik_kuis(&pelaku(&me), course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(statistik_dto(&hasil)))
}

pub async fn grade(
    user: Authenticated<User>,
    Params((course_id, attempt_id)): Params<(u64, u64)>,
    Valid(input): Valid<NilaiEsaiMasuk>,
) -> laravel::Result<Json<HasilNilaiEsaiDto>> {
    let Authenticated(me) = user;
    let hasil = actions::nilai_esai(&pelaku(&me), course_id, attempt_id, input.score, input.feedback)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(HasilNilaiEsaiDto {
        status: hasil.status,
        score: hasil.score,
        passed: hasil.passed,
    }))
}
