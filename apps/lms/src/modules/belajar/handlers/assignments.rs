use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, BarisNilai, DetailMcqPengumpulan, HasilPengumpulanSiswa, ReviewTugas, TugasSiswa};
use super::super::handlers::pelaku;
use super::super::models::{Assignment, AssignmentSubmission};
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct SoalSiswaTugasDto {
    pub prompt: String,
    pub options: Vec<String>,
    pub is_multi: bool,
}

#[derive(Serialize)]
pub struct ReviewTugasDto {
    pub index: i64,
    pub correct: bool,
    pub correct_index: Option<i64>,
    pub answer_indexes: Option<Vec<i64>>,
}

fn review_tugas_dto(r: &ReviewTugas) -> ReviewTugasDto {
    ReviewTugasDto {
        index: r.index,
        correct: r.correct,
        correct_index: r.correct_index,
        answer_indexes: r.answer_indexes.clone(),
    }
}

#[derive(Serialize)]
pub struct MySubmissionDto {
    pub id: u64,
    pub text: String,
    pub file_key: Option<String>,
    pub file_name: Option<String>,
    pub answers: Vec<serde_json::Value>,
    pub status: String,
    pub score: Option<i64>,
    pub feedback: Option<String>,
    pub submitted_at: Timestamp,
    pub graded_at: Option<Timestamp>,
    pub attempts_used: Option<i64>,
    pub attempts_left: Option<i64>,
    pub passed: Option<bool>,
    pub correct: Option<i64>,
    pub total: Option<i64>,
    pub review: Option<Vec<ReviewTugasDto>>,
}

fn my_submission_dto(sub: &AssignmentSubmission, detail: Option<&DetailMcqPengumpulan>) -> MySubmissionDto {
    MySubmissionDto {
        id: sub.id,
        text: sub.text.clone(),
        file_key: sub.file_key.clone(),
        file_name: sub.file_name.clone(),
        answers: sub.answers.0.clone(),
        status: sub.status.clone(),
        score: sub.score,
        feedback: if sub.feedback.is_empty() {
            None
        } else {
            Some(sub.feedback.clone())
        },
        submitted_at: sub.created_at,
        graded_at: sub.graded_at,
        attempts_used: detail.map(|d| d.attempts_used),
        attempts_left: detail.map(|d| d.attempts_left),
        passed: detail.map(|d| d.passed),
        correct: detail.map(|d| d.correct),
        total: detail.map(|d| d.total),
        review: detail.map(|d| d.review.iter().map(review_tugas_dto).collect()),
    }
}

#[derive(Serialize)]
pub struct TugasSiswaDto {
    pub id: u64,
    pub course_id: u64,
    pub sub_section_id: Option<u64>,
    pub section_id: Option<u64>,
    pub order: i64,
    pub title: String,
    pub instructions: String,
    pub assignment_type: String,
    pub questions: Option<Vec<SoalSiswaTugasDto>>,
    pub is_preview: bool,
    pub due_at: Option<Timestamp>,
    pub max_score: i64,
    pub pass_score: Option<i64>,
    pub max_attempts: Option<i64>,
    pub show_answers: Option<bool>,
    pub created_at: Timestamp,
    pub my_submission: Option<MySubmissionDto>,
}

fn tugas_siswa_dto(t: &TugasSiswa) -> TugasSiswaDto {
    let a: &Assignment = &t.assignment;
    let is_mcq = a.assignment_type == "mcq";
    TugasSiswaDto {
        id: a.id,
        course_id: a.course_id,
        sub_section_id: a.sub_section_id,
        section_id: a.section_id,
        order: a.order,
        title: a.title.clone(),
        instructions: a.instructions.clone(),
        assignment_type: a.assignment_type.clone(),
        questions: if is_mcq {
            Some(
                t.questions
                    .iter()
                    .map(|q| SoalSiswaTugasDto {
                        prompt: q.prompt.clone(),
                        options: q.options.as_ref().map(|o| o.0.clone()).unwrap_or_default(),
                        is_multi: q.is_multi,
                    })
                    .collect(),
            )
        } else {
            None
        },
        is_preview: a.is_preview,
        due_at: a.due_at,
        max_score: a.max_score,
        pass_score: if is_mcq { Some(a.pass_score) } else { None },
        max_attempts: if is_mcq { Some(a.max_attempts) } else { None },
        show_answers: if is_mcq { Some(a.show_answers) } else { None },
        created_at: a.created_at,
        my_submission: t
            .my_submission
            .as_ref()
            .map(|s| my_submission_dto(s, t.mcq_detail.as_ref())),
    }
}

#[derive(Serialize)]
pub struct DaftarTugasSiswaDto {
    pub items: Vec<TugasSiswaDto>,
}

#[derive(Serialize)]
pub struct HasilKumpulDto {
    pub submission: MySubmissionDto,
}

#[laravel::input]
#[validate(authenticated)]
pub struct KumpulMasuk {
    #[serde(default)]
    #[validate(max_length(20000))]
    pub text: Option<String>,
    #[serde(default)]
    #[validate(max_length(255))]
    pub file_key: Option<String>,
    #[serde(default)]
    #[validate(max_length(180))]
    pub file_name: Option<String>,
    #[serde(default)]
    #[validate(max_items(100))]
    pub answers: Vec<serde_json::Value>,
}

#[derive(Serialize)]
pub struct BarisNilaiDto {
    pub kind: String,
    pub course_id: u64,
    pub course_title: String,
    pub title: String,
    pub submitted_at: Option<Timestamp>,
    pub status: String,
    pub score: Option<i64>,
    pub max_score: i64,
    pub passed: Option<bool>,
    pub feedback: Option<String>,
}

fn baris_nilai_dto(b: &BarisNilai) -> BarisNilaiDto {
    BarisNilaiDto {
        kind: b.kind.clone(),
        course_id: b.course_id,
        course_title: b.course_title.clone(),
        title: b.title.clone(),
        submitted_at: b.submitted_at,
        status: b.status.clone(),
        score: b.score,
        max_score: b.max_score,
        passed: b.passed,
        feedback: b.feedback.clone(),
    }
}

#[derive(Serialize)]
pub struct DaftarNilaiDto {
    pub items: Vec<BarisNilaiDto>,
}

pub async fn course(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<DaftarTugasSiswaDto>> {
    let Authenticated(me) = user;
    let rows = actions::daftar_tugas_siswa(&pelaku(&me), course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(DaftarTugasSiswaDto {
        items: rows.iter().map(tugas_siswa_dto).collect(),
    }))
}

pub async fn submit(
    user: Authenticated<User>,
    Params(assignment_id): Params<u64>,
    Valid(input): Valid<KumpulMasuk>,
) -> laravel::Result<Json<HasilKumpulDto>> {
    let Authenticated(me) = user;
    let hasil: HasilPengumpulanSiswa = actions::kumpul_tugas(
        &pelaku(&me),
        assignment_id,
        actions::PengumpulanBaru {
            text: input.text,
            file_key: input.file_key,
            file_name: input.file_name,
            answers: input.answers,
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(HasilKumpulDto {
        submission: my_submission_dto(&hasil.submission, hasil.mcq_detail.as_ref()),
    }))
}

pub async fn grades(user: Authenticated<User>) -> laravel::Result<Json<DaftarNilaiDto>> {
    let Authenticated(me) = user;
    let rows = actions::daftar_nilai_saya(me.id).await.map_err(ke_galat_framework)?;
    Ok(Json(DaftarNilaiDto {
        items: rows.iter().map(baris_nilai_dto).collect(),
    }))
}
