use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::Sometimes;
use serde::Serialize;

use super::super::actions::{self, PengumpulanMentor, TugasBaru, TugasLengkap, TugasTambal};
use super::super::domain::{JenisTugas, SoalTugas};
use super::super::handlers::pelaku;
use super::super::models::{Assignment, AssignmentQuestion, AssignmentSubmission};
use crate::adaptor::galat::ke_galat_framework;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct SoalMentorDto {
    pub prompt: String,
    pub options: Vec<String>,
    pub correct_index: Option<i64>,
    pub is_multi: bool,
    pub correct_indexes: Option<Vec<i64>>,
}

fn soal_mentor_dto(q: &AssignmentQuestion) -> SoalMentorDto {
    SoalMentorDto {
        prompt: q.prompt.clone(),
        options: q.options.as_ref().map(|o| o.0.clone()).unwrap_or_default(),
        correct_index: q.correct_index,
        is_multi: q.is_multi,
        correct_indexes: if q.is_multi {
            Some(q.correct_indexes.as_ref().map(|c| c.0.clone()).unwrap_or_default())
        } else {
            None
        },
    }
}

#[derive(Serialize)]
pub struct TugasMentorDto {
    pub id: u64,
    pub course_id: u64,
    pub sub_section_id: Option<u64>,
    pub section_id: Option<u64>,
    pub order: i64,
    pub title: String,
    pub instructions: String,
    pub assignment_type: String,
    pub questions: Vec<SoalMentorDto>,
    pub is_preview: bool,
    pub due_at: Option<Timestamp>,
    pub max_score: i64,
    pub pass_score: Option<i64>,
    pub max_attempts: Option<i64>,
    pub show_answers: Option<bool>,
    pub created_at: Timestamp,
    pub submissions_count: i64,
}

fn tugas_mentor_dto(t: &TugasLengkap) -> TugasMentorDto {
    let a: &Assignment = &t.assignment;
    let is_mcq = a.assignment_type == "mcq";
    TugasMentorDto {
        id: a.id,
        course_id: a.course_id,
        sub_section_id: a.sub_section_id,
        section_id: a.section_id,
        order: a.order,
        title: a.title.clone(),
        instructions: a.instructions.clone(),
        assignment_type: a.assignment_type.clone(),
        questions: if is_mcq {
            t.questions.iter().map(soal_mentor_dto).collect()
        } else {
            Vec::new()
        },
        is_preview: a.is_preview,
        due_at: a.due_at,
        max_score: a.max_score,
        pass_score: if is_mcq { Some(a.pass_score) } else { None },
        max_attempts: if is_mcq { Some(a.max_attempts) } else { None },
        show_answers: if is_mcq { Some(a.show_answers) } else { None },
        created_at: a.created_at,
        submissions_count: t.submissions_count,
    }
}

#[derive(Serialize)]
pub struct DaftarTugasMentorDto {
    pub items: Vec<TugasMentorDto>,
}

#[derive(Serialize)]
pub struct TugasBungkusDto {
    pub assignment: TugasMentorDto,
}

#[derive(Serialize)]
pub struct SubmissionRowDto {
    pub id: u64,
    pub assignment_id: u64,
    pub assignment_title: String,
    pub max_score: i64,
    pub student_id: u64,
    pub student_name: String,
    pub student_email: String,
    pub text: String,
    pub file_key: Option<String>,
    pub file_name: Option<String>,
    pub answers: Vec<serde_json::Value>,
    pub status: String,
    pub score: Option<i64>,
    pub feedback: Option<String>,
    pub submitted_at: Timestamp,
    pub graded_at: Option<Timestamp>,
}

fn submission_row_dto(a: &Assignment, row: &PengumpulanMentor) -> SubmissionRowDto {
    let s: &AssignmentSubmission = &row.submission;
    SubmissionRowDto {
        id: s.id,
        assignment_id: a.id,
        assignment_title: a.title.clone(),
        max_score: a.max_score,
        student_id: s.student_id,
        student_name: row.student_name.clone(),
        student_email: row.student_email.clone(),
        text: s.text.clone(),
        file_key: s.file_key.clone(),
        file_name: s.file_name.clone(),
        answers: s.answers.0.clone(),
        status: s.status.clone(),
        score: s.score,
        feedback: if s.feedback.is_empty() {
            None
        } else {
            Some(s.feedback.clone())
        },
        submitted_at: s.created_at,
        graded_at: s.graded_at,
    }
}

#[derive(Serialize)]
pub struct DaftarPengumpulanDto {
    pub items: Vec<SubmissionRowDto>,
}

#[derive(Serialize)]
pub struct HasilNilaiDto {
    pub submission: SubmissionRowDto,
}

#[laravel::input]
pub struct SoalMasuk {
    #[validate(required, min_length(3), max_length(500))]
    pub prompt: String,
    #[serde(default)]
    pub options: Vec<String>,
    #[serde(default)]
    pub correct_index: Option<i64>,
    #[serde(default)]
    pub multi: Option<bool>,
    #[serde(default)]
    pub correct_indexes: Option<Vec<i64>>,
}

fn soal_domain(s: &SoalMasuk) -> SoalTugas {
    SoalTugas {
        prompt: s.prompt.clone(),
        options: s.options.clone(),
        correct_index: s.correct_index,
        is_multi: s.multi.unwrap_or(false),
        correct_indexes: s.correct_indexes.clone().unwrap_or_default(),
    }
}

fn parse_tanggal(teks: &Option<String>) -> Result<Option<Timestamp>, Galat> {
    match teks {
        None => Ok(None),
        Some(t) if t.trim().is_empty() => Ok(None),
        Some(t) => t
            .trim()
            .parse::<jiff::Timestamp>()
            .map(Some)
            .map_err(|_| Galat::baru(JenisGalat::TidakValid, "Tanggal tenggat tidak valid")),
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct TugasMasuk {
    #[validate(required, min_length(3), max_length(160))]
    pub title: String,
    #[validate(required, min_length(10), max_length(10000))]
    pub instructions: String,
    #[serde(rename = "type", default)]
    #[validate(one_of(["essay", "mcq"]))]
    pub assignment_type: Option<String>,
    #[serde(default)]
    pub sub_section_id: Option<u64>,
    #[serde(default)]
    pub section_id: Option<u64>,
    #[serde(default)]
    pub questions: Vec<SoalMasuk>,
    #[serde(default)]
    pub is_preview: Option<bool>,
    #[serde(default)]
    pub due_at: Option<String>,
    #[serde(default)]
    #[validate(min_value(1), max_value(100))]
    pub max_score: Option<i64>,
    #[serde(default)]
    #[validate(min_value(0), max_value(100))]
    pub pass_score: Option<i64>,
    #[serde(default)]
    #[validate(min_value(0), max_value(20))]
    pub max_attempts: Option<i64>,
    #[serde(default)]
    pub show_answers: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TugasTambalMasuk {
    #[validate(min_length(3), max_length(160))]
    pub title: Sometimes<String>,
    #[validate(min_length(10), max_length(10000))]
    pub instructions: Sometimes<String>,
    #[serde(rename = "type")]
    #[validate(one_of(["essay", "mcq"]))]
    pub assignment_type: Sometimes<String>,
    pub sub_section_id: Sometimes<Option<u64>>,
    pub section_id: Sometimes<Option<u64>>,
    pub questions: Sometimes<Vec<SoalMasuk>>,
    pub is_preview: Sometimes<bool>,
    pub due_at: Sometimes<String>,
    #[validate(min_value(1), max_value(100))]
    pub max_score: Sometimes<i64>,
    #[validate(min_value(0), max_value(100))]
    pub pass_score: Sometimes<i64>,
    #[validate(min_value(0), max_value(20))]
    pub max_attempts: Sometimes<i64>,
    pub show_answers: Sometimes<bool>,
    #[validate(min_value(0), max_value(1000000))]
    pub order: Sometimes<i64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct NilaiMasuk {
    #[validate(required, min_value(0), max_value(100))]
    pub score: i64,
    #[serde(default)]
    #[validate(max_length(2000))]
    pub feedback: Option<String>,
}

pub async fn index(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<DaftarTugasMentorDto>> {
    let Authenticated(me) = user;
    let rows = actions::daftar_tugas_mentor(&pelaku(&me), course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(DaftarTugasMentorDto {
        items: rows.iter().map(tugas_mentor_dto).collect(),
    }))
}

pub async fn store(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<TugasMasuk>,
) -> laravel::Result<Json<TugasBungkusDto>> {
    let Authenticated(me) = user;
    let due_at = parse_tanggal(&input.due_at).map_err(ke_galat_framework)?;
    let jenis = input
        .assignment_type
        .as_deref()
        .and_then(JenisTugas::dari_str)
        .unwrap_or_default();
    let created = actions::buat_tugas(
        &pelaku(&me),
        course_id,
        TugasBaru {
            title: input.title,
            instructions: input.instructions,
            jenis,
            sub_section_id: input.sub_section_id,
            section_id: input.section_id,
            is_preview: input.is_preview.unwrap_or(false),
            due_at,
            max_score: input.max_score.unwrap_or(100),
            pass_score: input.pass_score.unwrap_or(70),
            max_attempts: input.max_attempts.unwrap_or(3),
            show_answers: input.show_answers.unwrap_or(false),
            questions: input.questions.iter().map(soal_domain).collect(),
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(TugasBungkusDto {
        assignment: tugas_mentor_dto(&created),
    }))
}

pub async fn update(
    user: Authenticated<User>,
    Params(assignment_id): Params<u64>,
    Valid(input): Valid<TugasTambalMasuk>,
) -> laravel::Result<Json<TugasBungkusDto>> {
    let Authenticated(me) = user;
    let due_at: Option<Option<Timestamp>> = if input.due_at.is_missing() {
        None
    } else {
        let mentah = input.due_at.present().cloned();
        Some(parse_tanggal(&mentah).map_err(ke_galat_framework)?)
    };
    let tambal = TugasTambal {
        title: input.title.present().cloned(),
        instructions: input.instructions.present().cloned(),
        jenis: input.assignment_type.present().and_then(|s| JenisTugas::dari_str(s)),
        sub_section_id: if input.sub_section_id.is_missing() {
            None
        } else {
            Some(input.sub_section_id.present().copied().flatten())
        },
        section_id: if input.section_id.is_missing() {
            None
        } else {
            Some(input.section_id.present().copied().flatten())
        },
        is_preview: input.is_preview.present().copied(),
        due_at,
        max_score: input.max_score.present().copied(),
        pass_score: input.pass_score.present().copied(),
        max_attempts: input.max_attempts.present().copied(),
        show_answers: input.show_answers.present().copied(),
        order: input.order.present().copied(),
        questions: input
            .questions
            .present()
            .map(|rows| rows.iter().map(soal_domain).collect()),
    };
    let updated = actions::ubah_tugas(&pelaku(&me), assignment_id, tambal)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(TugasBungkusDto {
        assignment: tugas_mentor_dto(&updated),
    }))
}

pub async fn destroy(
    user: Authenticated<User>,
    Params(assignment_id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    actions::hapus_tugas(&pelaku(&me), assignment_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn submissions(
    user: Authenticated<User>,
    Params(assignment_id): Params<u64>,
) -> laravel::Result<Json<DaftarPengumpulanDto>> {
    let Authenticated(me) = user;
    let daftar = actions::daftar_pengumpulan(&pelaku(&me), assignment_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(DaftarPengumpulanDto {
        items: daftar
            .rows
            .iter()
            .map(|r| submission_row_dto(&daftar.assignment, r))
            .collect(),
    }))
}

pub async fn grade(
    user: Authenticated<User>,
    Params((_assignment_id, submission_id)): Params<(u64, u64)>,
    Valid(input): Valid<NilaiMasuk>,
) -> laravel::Result<Json<HasilNilaiDto>> {
    let Authenticated(me) = user;
    let hasil = actions::nilai_pengumpulan(
        &pelaku(&me),
        submission_id,
        actions::NilaiPengumpulanMasuk {
            score: input.score,
            feedback: input.feedback,
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    let row = PengumpulanMentor {
        submission: hasil.submission.clone(),
        student_name: hasil.student_name.clone(),
        student_email: hasil.student_email.clone(),
    };
    Ok(Json(HasilNilaiDto {
        submission: submission_row_dto(&hasil.assignment, &row),
    }))
}
