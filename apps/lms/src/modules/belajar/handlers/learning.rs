use laravel::prelude::*;
use serde::Serialize;

use super::super::actions::{self, HasilPercobaan, ReviewSoal, TampilanItem, TampilanKursus};
use super::super::domain::{JawabanKuis, JenisSoalKuis};
use super::super::handlers::pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::{Category, Course, Lecture, QuizQuestion};

#[derive(Serialize)]
pub struct CategoryDto {
    pub id: u64,
    pub name: String,
    pub slug: String,
}

#[derive(Serialize)]
pub struct CourseLearnerDto {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub summary: String,
    pub description: String,
    pub price: i64,
    pub currency: String,
    pub status: String,
    pub difficulty: String,
    pub language: String,
    pub students_count: i64,
    pub rating_avg: f64,
    pub rating_count: i64,
    pub featured: bool,
    pub mentor_id: u64,
    pub mentor_name: String,
    pub category: Option<CategoryDto>,
    pub learnings: Vec<String>,
    pub requirements: Vec<String>,
    pub thumbnail_key: String,
    pub promo_video_key: String,
}

#[derive(Serialize)]
pub struct LectureRingkasDto {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub duration_sec: i64,
    pub has_video: bool,
    pub sub_section_id: Option<u64>,
    pub is_preview: bool,
}

fn lecture_ringkas(l: &Lecture) -> LectureRingkasDto {
    LectureRingkasDto {
        id: l.id,
        title: l.title.clone(),
        lecture_type: l.lecture_type.clone(),
        order: l.order,
        duration_sec: l.duration_sec,
        has_video: !l.video_key.is_empty(),
        sub_section_id: l.sub_section_id,
        is_preview: l.is_preview,
    }
}

#[derive(Serialize)]
pub struct SubBabLearnerDto {
    pub id: u64,
    pub title: String,
    pub order: i64,
    #[serde(rename = "lectures")]
    pub daftar_item: Vec<LectureRingkasDto>,
}

#[derive(Serialize)]
pub struct BabLearnerDto {
    pub id: u64,
    pub title: String,
    pub order: i64,
    #[serde(rename = "lectures")]
    pub daftar_item: Vec<LectureRingkasDto>,
    pub subsections: Vec<SubBabLearnerDto>,
}

#[derive(Serialize)]
pub struct CourseLearnerViewDto {
    pub course: CourseLearnerDto,
    pub curriculum: Vec<BabLearnerDto>,
}

fn bab_learner(section: &crate::modules::katalog::models::Section, view: &TampilanKursus) -> BabLearnerDto {
    BabLearnerDto {
        id: section.id,
        title: section.title.clone(),
        order: section.order,
        daftar_item: view
            .daftar_item
            .iter()
            .filter(|l| l.section_id == section.id && l.sub_section_id.is_none())
            .map(lecture_ringkas)
            .collect(),
        subsections: view
            .daftar_sub_bab
            .iter()
            .filter(|s| s.section_id == section.id)
            .map(|s| SubBabLearnerDto {
                id: s.id,
                title: s.title.clone(),
                order: s.order,
                daftar_item: view
                    .daftar_item
                    .iter()
                    .filter(|l| l.sub_section_id == Some(s.id))
                    .map(lecture_ringkas)
                    .collect(),
            })
            .collect(),
    }
}

fn course_learner(course: &Course, view: &TampilanKursus) -> CourseLearnerDto {
    CourseLearnerDto {
        id: course.id,
        title: course.title.clone(),
        slug: course.slug.clone(),
        summary: course.summary.clone(),
        description: course.description.clone(),
        price: course.price,
        currency: course.currency.clone(),
        status: course.status.clone(),
        difficulty: course.difficulty.clone(),
        language: course.language.clone(),
        students_count: course.students_count,
        rating_avg: course.rating_avg,
        rating_count: course.rating_count,
        featured: course.featured,
        mentor_id: course.mentor_id,
        mentor_name: view.mentor_name.clone(),
        category: view.category.as_ref().map(|c: &Category| CategoryDto {
            id: c.id,
            name: c.name.clone(),
            slug: c.slug.clone(),
        }),
        learnings: course.learnings.0.clone(),
        requirements: course.requirements.0.clone(),
        thumbnail_key: course.thumbnail_key.clone(),
        promo_video_key: course.promo_video_key.clone(),
    }
}

#[derive(Serialize)]
pub struct SoalSiswaDto {
    pub prompt: String,
    pub question_type: String,
    pub options: Option<Vec<String>>,
}

#[derive(Serialize)]
pub struct QuizSiswaDto {
    pub pass_score: i64,
    pub max_attempts: i64,
    pub attempts_used: i64,
    pub attempts_left: i64,
    pub passed: bool,
    pub best_score: Option<i64>,
    pub pending_review: bool,
    pub essay_count: i64,
    pub show_answers: bool,
    pub questions: Vec<SoalSiswaDto>,
}

#[derive(Serialize)]
pub struct LectureDetailDto {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub section_id: u64,
    pub sub_section_id: Option<u64>,
    pub duration_sec: i64,
    // Kunci storage, bukan URL presign: presign adalah kontrak modul media.
    pub video_key: Option<String>,
    pub body: Option<String>,
    pub material_key: Option<String>,
    pub material_name: Option<String>,
    pub material_downloadable: Option<bool>,
    pub quiz: Option<QuizSiswaDto>,
}

fn soal_siswa(q: &QuizQuestion) -> SoalSiswaDto {
    let jenis = JenisSoalKuis::dari(&q.question_type);
    SoalSiswaDto {
        prompt: q.prompt.clone(),
        question_type: if jenis == JenisSoalKuis::Essay {
            "essay".to_owned()
        } else {
            "mcq".to_owned()
        },
        options: if jenis == JenisSoalKuis::Essay {
            None
        } else {
            Some(q.options.as_ref().map(|o| o.0.clone()).unwrap_or_default())
        },
    }
}

fn lecture_detail(view: &TampilanItem) -> LectureDetailDto {
    let item = &view.item;
    let quiz = view.quiz.as_ref().map(|t| QuizSiswaDto {
        pass_score: t.quiz.pass_score,
        max_attempts: t.quiz.max_attempts,
        attempts_used: t.attempts_used,
        attempts_left: t.attempts_left,
        passed: t.passed,
        best_score: t.best_score,
        pending_review: t.pending_review,
        essay_count: t.essay_count,
        show_answers: t.quiz.show_answers,
        questions: t.daftar_soal.iter().map(soal_siswa).collect(),
    });
    LectureDetailDto {
        id: item.id,
        title: item.title.clone(),
        lecture_type: item.lecture_type.clone(),
        order: item.order,
        section_id: item.section_id,
        sub_section_id: item.sub_section_id,
        duration_sec: item.duration_sec,
        video_key: if item.video_key.is_empty() {
            None
        } else {
            Some(item.video_key.clone())
        },
        body: if item.lecture_type == "article" {
            item.content_body.clone()
        } else {
            None
        },
        material_key: if item.material_key.is_empty() {
            None
        } else {
            Some(item.material_key.clone())
        },
        material_name: item.material_name.clone(),
        material_downloadable: Some(item.material_downloadable),
        quiz,
    }
}

#[derive(Serialize)]
pub struct ReviewDto {
    pub index: i64,
    pub correct: bool,
    pub correct_index: Option<i64>,
}

fn review_dto(r: &ReviewSoal) -> ReviewDto {
    ReviewDto {
        index: r.index,
        correct: r.correct,
        correct_index: r.correct_index,
    }
}

#[derive(Serialize)]
pub struct ProgressRingkasanDto {
    pub percent: i64,
    pub done: i64,
    pub total: i64,
}

#[derive(Serialize)]
pub struct AttemptResultDto {
    pub score: i64,
    pub passed: bool,
    pub correct: i64,
    pub total: i64,
    pub attempts_used: i64,
    pub attempts_left: i64,
    pub pending_review: bool,
    pub review: Vec<ReviewDto>,
    pub progress: ProgressRingkasanDto,
}

fn attempt_dto(h: &HasilPercobaan) -> AttemptResultDto {
    AttemptResultDto {
        score: h.score,
        passed: h.passed,
        correct: h.correct,
        total: h.total,
        attempts_used: h.attempts_used,
        attempts_left: h.attempts_left,
        pending_review: h.pending_review,
        review: h.review.iter().map(review_dto).collect(),
        progress: ProgressRingkasanDto {
            percent: h.progress_percent,
            done: h.progress_done,
            total: h.progress_total,
        },
    }
}

pub async fn course(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Json<CourseLearnerViewDto>> {
    let Authenticated(me) = user;
    let view = actions::tampilan_kursus(&pelaku(&me), course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(CourseLearnerViewDto {
        course: course_learner(&view.course, &view),
        curriculum: view.daftar_bab.iter().map(|s| bab_learner(s, &view)).collect(),
    }))
}

pub async fn lecture(
    user: Authenticated<User>,
    Params((course_id, lecture_id)): Params<(u64, u64)>,
) -> laravel::Result<Json<LectureDetailDto>> {
    let Authenticated(me) = user;
    let view = actions::tampilan_item(&pelaku(&me), course_id, lecture_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(lecture_detail(&view)))
}

#[laravel::input]
#[validate(authenticated)]
pub struct QuizAttemptMasuk {
    #[validate(required, max_items(100))]
    pub answers: Vec<serde_json::Value>,
}

fn jawaban_dari(value: &serde_json::Value) -> Result<JawabanKuis, Galat> {
    if let Some(i) = value.as_i64() {
        if !(-1..=9).contains(&i) {
            return Err(Galat::baru(JenisGalat::TidakValid, "Jawaban kuis tidak valid"));
        }
        return Ok(JawabanKuis::Mcq(i));
    }
    if let Some(t) = value.as_str() {
        let bersih = t.trim();
        if bersih.is_empty() || bersih.chars().count() > 5000 {
            return Err(Galat::baru(JenisGalat::TidakValid, "Jawaban esai tidak valid"));
        }
        return Ok(JawabanKuis::Essay(bersih.to_owned()));
    }
    Err(Galat::baru(JenisGalat::TidakValid, "Jawaban kuis tidak valid"))
}

pub async fn attempt(
    user: Authenticated<User>,
    Params((course_id, lecture_id)): Params<(u64, u64)>,
    Valid(input): Valid<QuizAttemptMasuk>,
) -> laravel::Result<Json<AttemptResultDto>> {
    let Authenticated(me) = user;
    let jawaban: Vec<JawabanKuis> = input
        .answers
        .iter()
        .map(jawaban_dari)
        .collect::<Result<Vec<_>, _>>()
        .map_err(ke_galat_framework)?;
    let hasil = actions::kerjakan_kuis(&pelaku(&me), course_id, lecture_id, jawaban)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(attempt_dto(&hasil)))
}
