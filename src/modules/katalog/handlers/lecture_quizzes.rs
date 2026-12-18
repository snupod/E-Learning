use laravel::prelude::*;
use serde::Serialize;

use super::super::actions;
use super::super::domain::{JenisSoal, SoalBaru};
use super::super::handlers::pelaku;
use super::super::models::{Quiz, QuizQuestion};
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct SoalDto {
    pub prompt: String,
    pub question_type: String,
    pub options: Option<Vec<String>>,
    pub answer_index: Option<i64>,
}

#[derive(Serialize)]
pub struct KuisDto {
    pub pass_score: i64,
    pub max_attempts: i64,
    pub show_answers: bool,
    pub questions: Vec<SoalDto>,
}

fn kuis_dto(quiz: &Quiz, questions: &[QuizQuestion]) -> KuisDto {
    KuisDto {
        pass_score: quiz.pass_score,
        max_attempts: quiz.max_attempts,
        show_answers: quiz.show_answers,
        questions: questions
            .iter()
            .map(|q| SoalDto {
                prompt: q.prompt.clone(),
                question_type: q.question_type.clone(),
                options: q.options.as_ref().map(|o| o.0.clone()),
                answer_index: q.answer_index,
            })
            .collect(),
    }
}

#[laravel::input]
pub struct SoalMasuk {
    #[validate(required, min_length(3), max_length(500))]
    pub prompt: String,
    #[serde(rename = "type", default)]
    #[validate(one_of(["mcq", "essay"]))]
    pub question_type: Option<String>,
    pub options: Option<Vec<String>>,
    pub answer_index: Option<i64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanKuis {
    #[validate(min_value(10), max_value(100))]
    pub pass_score: Option<i64>,
    #[validate(min_value(1), max_value(10))]
    pub max_attempts: Option<i64>,
    pub show_answers: Option<bool>,
    #[validate(required)]
    pub questions: Vec<SoalMasuk>,
}

pub async fn store(
    user: Authenticated<User>,
    Params(lecture_id): Params<u64>,
    Valid(input): Valid<SimpanKuis>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let questions: Vec<SoalBaru> = input
        .questions
        .iter()
        .map(|s| SoalBaru {
            prompt: s.prompt.clone(),
            jenis: s
                .question_type
                .as_deref()
                .and_then(JenisSoal::dari_str)
                .unwrap_or(JenisSoal::Mcq),
            opsi: s.options.clone().unwrap_or_default(),
            indeks_jawaban: s.answer_index,
        })
        .collect();
    let lecture = actions::pasang_kuis(
        &pelaku(&me),
        lecture_id,
        actions::KuisBaru {
            pass_score: input.pass_score.unwrap_or(70),
            max_attempts: input.max_attempts.unwrap_or(3),
            show_answers: input.show_answers.unwrap_or(false),
            questions,
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "id": lecture.id,
        "type": lecture.lecture_type,
    })))
}

pub async fn show(
    user: Authenticated<User>,
    Params(lecture_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let hasil = actions::ambil_kuis(&pelaku(&me), lecture_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "quiz": hasil.as_ref().map(|k| kuis_dto(&k.quiz, &k.questions))
    })))
}
