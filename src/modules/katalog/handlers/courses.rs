use std::collections::HashMap;

use laravel::container::Inject;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::Sometimes;
use serde::Serialize;

use super::super::actions::{self, KurikulumKursus, SaringanKursusPublik};
use super::super::domain::{BahasaKursus, TemplateSertifikat, TingkatKursus};
use super::super::handlers::pelaku;
use super::super::models::{Category, Course, CoursePolicy, Lecture, Section, SubSection};
use super::pastikan_kepemilikan_kursus;
use super::tautan_media;
use crate::adaptor::galat::ke_galat_framework;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::actions as identitas_actions;
use crate::modules::identitas::models::User;

// ---------------------------------------------------------------------------
// DTO
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct KartuKursus {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub summary: String,
    pub price: i64,
    pub currency: String,
    pub status: String,
    pub difficulty: String,
    pub language: String,
    pub students_count: i64,
    pub rating_avg: f64,
    pub rating_count: i64,
    pub is_free: bool,
    pub mentor_id: u64,
    pub mentor_name: String,
    pub category_id: Option<u64>,
    pub category_name: String,
    pub has_thumbnail: bool,
    pub thumbnail_key: String,
    pub thumbnail_url: Option<String>,
    pub featured: bool,
    pub created_at: Timestamp,
}

/// Tautan thumbnail per id kursus: satu presign per baris, kegagalan
/// menjadi `None` (halaman tetap tampil).
async fn tautan_kartu(courses: &[Course], penyimpan: &dyn Penyimpan) -> HashMap<u64, Option<String>> {
    let mut peta = HashMap::with_capacity(courses.len());
    for course in courses {
        peta.insert(course.id, tautan_media(penyimpan, &course.thumbnail_key).await);
    }
    peta
}

fn kartu(course: &Course, category_name: &str, mentor_name: &str, thumbnail_url: Option<String>) -> KartuKursus {
    KartuKursus {
        id: course.id,
        title: course.title.clone(),
        slug: course.slug.clone(),
        summary: course.summary.clone(),
        price: course.price,
        currency: course.currency.clone(),
        status: course.status.clone(),
        difficulty: course.difficulty.clone(),
        language: course.language.clone(),
        students_count: course.students_count,
        rating_avg: course.rating_avg,
        rating_count: course.rating_count,
        is_free: course.price == 0,
        mentor_id: course.mentor_id,
        mentor_name: mentor_name.to_owned(),
        category_id: course.category_id,
        category_name: category_name.to_owned(),
        has_thumbnail: !course.thumbnail_key.is_empty(),
        thumbnail_key: course.thumbnail_key.clone(),
        thumbnail_url,
        featured: course.featured,
        created_at: course.created_at,
    }
}

async fn nama_kategori(courses: &[Course]) -> laravel::Result<HashMap<u64, String>> {
    let ids: Vec<u64> = courses.iter().filter_map(|c| c.category_id).collect();
    let categories: Vec<Category> = actions::kategori_berdasarkan_id(&ids)
        .await
        .map_err(ke_galat_framework)?;
    Ok(categories.into_iter().map(|c| (c.id, c.name)).collect())
}

/// Nama mentor per id pengguna (satu kueri batch lewat API publik identitas).
async fn nama_mentor(courses: &[Course]) -> laravel::Result<HashMap<u64, String>> {
    let ids: Vec<u64> = courses.iter().map(|c| c.mentor_id).collect();
    identitas_actions::nama_pengguna(&ids).await
}

fn mentor_dari<'a>(peta: &'a HashMap<u64, String>, course: &Course) -> &'a str {
    peta.get(&course.mentor_id).map(String::as_str).unwrap_or("Mentor")
}

#[derive(Serialize)]
pub struct LecturePublik {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub duration_sec: i64,
    pub has_video: bool,
    pub sub_section_id: Option<u64>,
    pub is_preview: bool,
}

fn lecture_publik(l: &Lecture) -> LecturePublik {
    LecturePublik {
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
pub struct SubBabPublik {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub lectures: Vec<LecturePublik>,
}

#[derive(Serialize)]
pub struct BabPublik {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub lectures: Vec<LecturePublik>,
    pub subsections: Vec<SubBabPublik>,
}

fn bab_publik(section: &Section, kurikulum: &KurikulumKursus) -> BabPublik {
    BabPublik {
        id: section.id,
        title: section.title.clone(),
        order: section.order,
        lectures: kurikulum
            .lectures
            .iter()
            .filter(|l| l.section_id == section.id && l.sub_section_id.is_none())
            .map(lecture_publik)
            .collect(),
        subsections: kurikulum
            .subsections
            .iter()
            .filter(|s| s.section_id == section.id)
            .map(|s| SubBabPublik {
                id: s.id,
                title: s.title.clone(),
                order: s.order,
                lectures: kurikulum
                    .lectures
                    .iter()
                    .filter(|l| l.sub_section_id == Some(s.id))
                    .map(lecture_publik)
                    .collect(),
            })
            .collect(),
    }
}

#[derive(Serialize)]
pub struct DetailPublik {
    pub course: DetailPublikIsi,
    pub curriculum: Vec<BabPublik>,
}

#[derive(Serialize)]
pub struct DetailPublikIsi {
    #[serde(flatten)]
    pub kartu: KartuKursus,
    pub description: String,
    pub learnings: Vec<String>,
    pub requirements: Vec<String>,
    pub promo_video_key: String,
    pub promo_video_url: Option<String>,
}

#[derive(Serialize)]
pub struct PratinjauDto {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub video_key: Option<String>,
    pub video_url: Option<String>,
    pub body: Option<String>,
    pub material_key: Option<String>,
    pub material_url: Option<String>,
    pub material_name: Option<String>,
    pub material_downloadable: Option<bool>,
}

// ---------------------------------------------------------------------------
// Publik
// ---------------------------------------------------------------------------

#[laravel::query]
pub struct SaringanPublik {
    pub q: Option<String>,
    pub category_id: Option<u64>,
    pub free_only: Option<String>,
    pub featured: Option<String>,
    pub difficulty: Option<String>,
    pub language: Option<String>,
    pub sort: Option<String>,
    pub limit: Option<u64>,
}

fn bool_query(teks: &Option<String>) -> bool {
    teks.as_deref() == Some("true")
}

pub async fn index(
    penyimpan: Inject<dyn Penyimpan>,
    Query(saringan): Query<SaringanPublik>,
) -> laravel::Result<Json<laravel::pagination::Paginator<KartuKursus>>> {
    let page = actions::daftar_kursus_publik(&SaringanKursusPublik {
        q: saringan.q.clone(),
        category_id: saringan.category_id,
        free_only: bool_query(&saringan.free_only),
        featured: saringan.featured.as_ref().map(|_| bool_query(&saringan.featured)),
        difficulty: saringan.difficulty.clone(),
        language: saringan.language.clone(),
        sort: saringan.sort.clone(),
        limit: saringan.limit.unwrap_or(12),
    })
    .await
    .map_err(ke_galat_framework)?;
    let names = nama_kategori(page.items()).await?;
    let mentors = nama_mentor(page.items()).await?;
    let tautan = tautan_kartu(page.items(), &*penyimpan).await;
    Ok(Json(page.map(|c| {
        let name = c
            .category_id
            .and_then(|id| names.get(&id))
            .map(String::as_str)
            .unwrap_or("-");
        kartu(
            &c,
            name,
            mentor_dari(&mentors, &c),
            tautan.get(&c.id).cloned().flatten(),
        )
    })))
}

pub async fn show(
    penyimpan: Inject<dyn Penyimpan>,
    Params(slug): Params<String>,
) -> laravel::Result<Json<DetailPublik>> {
    let course = actions::ambil_kursus_publik(&slug)
        .await
        .map_err(ke_galat_framework)?
        .ok_or_else(|| ke_galat_framework(Galat::baru(JenisGalat::TidakAda, "Course tidak ditemukan")))?;
    let kurikulum = actions::kurikulum_kursus(course.id).await.map_err(ke_galat_framework)?;
    let names = nama_kategori(std::slice::from_ref(&course)).await?;
    let mentors = nama_mentor(std::slice::from_ref(&course)).await?;
    let category_name = course
        .category_id
        .and_then(|id| names.get(&id))
        .map(String::as_str)
        .unwrap_or("-")
        .to_owned();
    Ok(Json(DetailPublik {
        course: DetailPublikIsi {
            kartu: kartu(
                &course,
                &category_name,
                mentor_dari(&mentors, &course),
                tautan_media(&*penyimpan, &course.thumbnail_key).await,
            ),
            description: course.description.clone(),
            learnings: course.learnings.0.clone(),
            requirements: course.requirements.0.clone(),
            promo_video_key: course.promo_video_key.clone(),
            promo_video_url: tautan_media(&*penyimpan, &course.promo_video_key).await,
        },
        curriculum: kurikulum.sections.iter().map(|s| bab_publik(s, &kurikulum)).collect(),
    }))
}

pub async fn preview(
    penyimpan: Inject<dyn Penyimpan>,
    Params((slug, lecture_id)): Params<(String, u64)>,
) -> laravel::Result<Json<PratinjauDto>> {
    let hasil = actions::pratinjau_lecture(&slug, lecture_id)
        .await
        .map_err(ke_galat_framework)?;
    let dto = match hasil {
        actions::PratinjauLecture::Video {
            lecture_id,
            judul,
            video_key,
        } => {
            let video_url = tautan_media(&*penyimpan, &video_key).await;
            PratinjauDto {
                id: lecture_id,
                title: judul,
                lecture_type: "video".to_owned(),
                video_key: Some(video_key),
                video_url,
                body: None,
                material_key: None,
                material_url: None,
                material_name: None,
                material_downloadable: None,
            }
        }
        actions::PratinjauLecture::Artikel { lecture_id, judul, isi } => PratinjauDto {
            id: lecture_id,
            title: judul,
            lecture_type: "article".to_owned(),
            video_key: None,
            video_url: None,
            body: Some(isi),
            material_key: None,
            material_url: None,
            material_name: None,
            material_downloadable: None,
        },
        actions::PratinjauLecture::Berkas {
            lecture_id,
            judul,
            material_key,
            material_name,
            boleh_unduh,
        } => {
            let material_url = tautan_media(&*penyimpan, &material_key).await;
            PratinjauDto {
                id: lecture_id,
                title: judul,
                lecture_type: "file".to_owned(),
                video_key: None,
                video_url: None,
                body: None,
                material_key: Some(material_key),
                material_url,
                material_name: Some(material_name),
                material_downloadable: Some(boleh_unduh),
            }
        }
    };
    Ok(Json(dto))
}

// ---------------------------------------------------------------------------
// Mentor
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct TemplateDto {
    pub image_key: String,
    pub name_pos: PosisiDto,
    pub code_pos: PosisiDto,
    pub name_font_size: Option<f64>,
    pub code_font_size: Option<f64>,
}

#[derive(Serialize)]
pub struct PosisiDto {
    pub x: f64,
    pub y: f64,
}

impl From<&TemplateSertifikat> for TemplateDto {
    fn from(t: &TemplateSertifikat) -> Self {
        TemplateDto {
            image_key: t.image_key.clone(),
            name_pos: PosisiDto {
                x: t.nama_x,
                y: t.nama_y,
            },
            code_pos: PosisiDto {
                x: t.kode_x,
                y: t.kode_y,
            },
            name_font_size: t.nama_font_size,
            code_font_size: t.kode_font_size,
        }
    }
}

#[derive(Serialize)]
pub struct LectureMentor {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub duration_sec: i64,
    pub content_body: Option<String>,
    pub video_key: String,
    pub material_key: String,
    pub material_name: Option<String>,
    pub material_downloadable: bool,
    pub is_preview: bool,
    pub sub_section_id: Option<u64>,
}

fn lecture_mentor(l: &Lecture) -> LectureMentor {
    LectureMentor {
        id: l.id,
        title: l.title.clone(),
        lecture_type: l.lecture_type.clone(),
        order: l.order,
        duration_sec: l.duration_sec,
        content_body: l.content_body.clone(),
        video_key: l.video_key.clone(),
        material_key: l.material_key.clone(),
        material_name: l.material_name.clone(),
        material_downloadable: l.material_downloadable,
        is_preview: l.is_preview,
        sub_section_id: l.sub_section_id,
    }
}

#[derive(Serialize)]
pub struct SubBabMentor {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub lectures: Vec<LectureMentor>,
}

#[derive(Serialize)]
pub struct BabMentor {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub lectures: Vec<LectureMentor>,
    pub subsections: Vec<SubBabMentor>,
}

#[derive(Serialize)]
pub struct DetailMentorIsi {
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
    pub learnings: Vec<String>,
    pub requirements: Vec<String>,
    pub thumbnail_key: String,
    pub thumbnail_url: Option<String>,
    pub promo_video_key: String,
    pub promo_video_url: Option<String>,
    pub featured: bool,
    pub students_count: i64,
    pub rating_count: i64,
    pub rating_avg: f64,
    pub rejection_note: Option<String>,
    pub certificate_template: Option<TemplateDto>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[derive(Serialize)]
pub struct DetailMentor {
    pub course: DetailMentorIsi,
    pub curriculum: Vec<BabMentor>,
}

pub(crate) async fn detail_mentor(course: &Course, penyimpan: &dyn Penyimpan) -> laravel::Result<DetailMentor> {
    let kurikulum = actions::kurikulum_kursus(course.id).await.map_err(ke_galat_framework)?;
    Ok(DetailMentor {
        course: DetailMentorIsi {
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
            learnings: course.learnings.0.clone(),
            requirements: course.requirements.0.clone(),
            thumbnail_key: course.thumbnail_key.clone(),
            thumbnail_url: tautan_media(penyimpan, &course.thumbnail_key).await,
            promo_video_key: course.promo_video_key.clone(),
            promo_video_url: tautan_media(penyimpan, &course.promo_video_key).await,
            featured: course.featured,
            students_count: course.students_count,
            rating_count: course.rating_count,
            rating_avg: course.rating_avg,
            rejection_note: course.rejection_note.clone(),
            certificate_template: actions::template_tersimpan(course).as_ref().map(TemplateDto::from),
            created_at: course.created_at,
            updated_at: course.updated_at,
        },
        curriculum: kurikulum
            .sections
            .iter()
            .map(|s| BabMentor {
                id: s.id,
                title: s.title.clone(),
                order: s.order,
                lectures: kurikulum
                    .lectures
                    .iter()
                    .filter(|l| l.section_id == s.id && l.sub_section_id.is_none())
                    .map(lecture_mentor)
                    .collect(),
                subsections: kurikulum
                    .subsections
                    .iter()
                    .filter(|sub: &&SubSection| sub.section_id == s.id)
                    .map(|sub| SubBabMentor {
                        id: sub.id,
                        title: sub.title.clone(),
                        order: sub.order,
                        lectures: kurikulum
                            .lectures
                            .iter()
                            .filter(|l| l.sub_section_id == Some(sub.id))
                            .map(lecture_mentor)
                            .collect(),
                    })
                    .collect(),
            })
            .collect(),
    })
}

#[laravel::query]
pub struct SaringanMentor {
    #[validate(one_of(["draft", "pending_review", "published", "rejected", "archived"]))]
    pub status: Option<String>,
    pub limit: Option<u64>,
}

pub async fn mentor_index(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Query(saringan): Query<SaringanMentor>,
) -> laravel::Result<Json<laravel::pagination::Paginator<KartuKursus>>> {
    let Authenticated(me) = user;
    let page = actions::daftar_kursus_milik(
        &pelaku(&me),
        saringan
            .status
            .as_deref()
            .and_then(super::super::domain::StatusKursus::dari_str),
        saringan.limit.unwrap_or(20),
    )
    .await
    .map_err(ke_galat_framework)?;
    let names = nama_kategori(page.items()).await?;
    let mentors = nama_mentor(page.items()).await?;
    let tautan = tautan_kartu(page.items(), &*penyimpan).await;
    Ok(Json(page.map(|c| {
        let name = c
            .category_id
            .and_then(|id| names.get(&id))
            .map(String::as_str)
            .unwrap_or("-");
        kartu(
            &c,
            name,
            mentor_dari(&mentors, &c),
            tautan.get(&c.id).cloned().flatten(),
        )
    })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanKursus {
    #[validate(required, min_length(4), max_length(140))]
    pub title: String,
    #[validate(required, exists(Category::id))]
    pub category_id: u64,
    #[validate(required, min_length(10), max_length(300))]
    pub summary: String,
    #[validate(required, min_length(100), max_length(20000))]
    pub description: String,
    #[serde(default)]
    #[validate(min_value(0), max_value(10000000))]
    pub price: Option<i64>,
    #[serde(default)]
    #[validate(one_of(["beginner", "intermediate", "advanced"]))]
    pub difficulty: Option<String>,
    #[serde(default)]
    #[validate(one_of(["id", "en"]))]
    pub language: Option<String>,
    #[serde(default)]
    pub learnings: Vec<String>,
    #[serde(default)]
    pub requirements: Vec<String>,
    #[serde(default)]
    #[validate(max_length(255))]
    pub thumbnail_key: Option<String>,
    #[serde(default)]
    #[validate(max_length(255))]
    pub promo_video_key: Option<String>,
}

pub async fn store(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Valid(input): Valid<SimpanKursus>,
) -> laravel::Result<Json<DetailMentor>> {
    let Authenticated(me) = user;
    let course = actions::buat_kursus(
        &pelaku(&me),
        actions::KursusBaru {
            title: input.title,
            category_id: input.category_id,
            summary: input.summary,
            description: input.description,
            price: input.price.unwrap_or(0),
            difficulty: input
                .difficulty
                .as_deref()
                .and_then(TingkatKursus::dari_str)
                .unwrap_or(TingkatKursus::Beginner),
            language: input
                .language
                .as_deref()
                .and_then(BahasaKursus::dari_str)
                .unwrap_or(BahasaKursus::Id),
            learnings: input.learnings,
            requirements: input.requirements,
            thumbnail_key: input.thumbnail_key.unwrap_or_default(),
            promo_video_key: input.promo_video_key.unwrap_or_default(),
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(detail_mentor(&course, &*penyimpan).await?))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahKursus {
    #[validate(min_length(4), max_length(140))]
    pub title: Sometimes<String>,
    #[validate(exists(Category::id))]
    pub category_id: Sometimes<u64>,
    #[validate(min_length(10), max_length(300))]
    pub summary: Sometimes<String>,
    #[validate(min_length(100), max_length(20000))]
    pub description: Sometimes<String>,
    #[validate(min_value(0), max_value(10000000))]
    pub price: Sometimes<i64>,
    #[validate(one_of(["beginner", "intermediate", "advanced"]))]
    pub difficulty: Sometimes<String>,
    #[validate(one_of(["id", "en"]))]
    pub language: Sometimes<String>,
    pub learnings: Sometimes<Vec<String>>,
    pub requirements: Sometimes<Vec<String>>,
    #[validate(max_length(255))]
    pub thumbnail_key: Sometimes<String>,
    #[validate(max_length(255))]
    pub promo_video_key: Sometimes<String>,
}

pub async fn show_mentor(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<DetailMentor>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_kursus(&me, id, CoursePolicy::view).await?;
    let pelaku = pelaku(&me);
    let course = actions::ambil_kursus_milik(id, &pelaku, pelaku.admin)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(detail_mentor(&course, &*penyimpan).await?))
}

pub async fn update(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Params(id): Params<u64>,
    Valid(input): Valid<UbahKursus>,
) -> laravel::Result<Json<DetailMentor>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_kursus(&me, id, CoursePolicy::update).await?;
    let pelaku = pelaku(&me);
    let course = actions::ubah_kursus(
        &pelaku,
        id,
        actions::TambalKursus {
            title: input.title.present().cloned(),
            category_id: input.category_id.present().copied(),
            summary: input.summary.present().cloned(),
            description: input.description.present().cloned(),
            price: input.price.present().copied(),
            difficulty: input.difficulty.present().and_then(|s| TingkatKursus::dari_str(s)),
            language: input.language.present().and_then(|s| BahasaKursus::dari_str(s)),
            learnings: input.learnings.present().cloned(),
            requirements: input.requirements.present().cloned(),
            thumbnail_key: input.thumbnail_key.present().cloned(),
            promo_video_key: input.promo_video_key.present().cloned(),
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(detail_mentor(&course, &*penyimpan).await?))
}

pub async fn destroy(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_kursus(&me, id, CoursePolicy::delete).await?;
    actions::hapus_kursus(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct TemplateMasuk {
    #[validate(required, max_length(255))]
    pub image_key: String,
    #[validate(required)]
    pub name_x: f64,
    #[validate(required)]
    pub name_y: f64,
    #[validate(required)]
    pub code_x: f64,
    #[validate(required)]
    pub code_y: f64,
    #[validate(min_value(6), max_value(120))]
    pub name_font_size: Option<f64>,
    #[validate(min_value(4), max_value(80))]
    pub code_font_size: Option<f64>,
}

pub async fn certificate_template_put(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<TemplateMasuk>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let template = TemplateSertifikat {
        image_key: input.image_key,
        nama_x: input.name_x,
        nama_y: input.name_y,
        kode_x: input.code_x,
        kode_y: input.code_y,
        nama_font_size: input.name_font_size,
        kode_font_size: input.code_font_size,
    };
    let course = actions::pasang_template_sertifikat(&pelaku(&me), id, &template)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "certificate_template": actions::template_tersimpan(&course).as_ref().map(TemplateDto::from)
    })))
}

pub async fn certificate_template_delete(
    user: Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    actions::hapus_template_sertifikat(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "certificate_template": null })))
}

#[derive(Serialize)]
pub struct ItemKelengkapanDto {
    pub key: &'static str,
    pub label: &'static str,
    pub done: bool,
}

#[derive(Serialize)]
pub struct KelengkapanDto {
    pub items: Vec<ItemKelengkapanDto>,
    pub ready: bool,
}

pub async fn completeness(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<KelengkapanDto>> {
    let Authenticated(me) = user;
    let hasil = actions::kelengkapan_kursus(id, &pelaku(&me))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(KelengkapanDto {
        items: hasil
            .items
            .into_iter()
            .map(|i| ItemKelengkapanDto {
                key: i.kunci,
                label: i.label,
                done: i.selesai,
            })
            .collect(),
        ready: hasil.siap,
    }))
}

#[laravel::input]
#[validate(authenticated)]
pub struct PesanMasuk {
    #[serde(default)]
    #[validate(max_length(1000))]
    pub welcome_message: String,
    #[serde(default)]
    #[validate(max_length(1000))]
    pub congrats_message: String,
}

#[laravel::query]
pub struct SaringanAdmin {
    #[validate(one_of(["draft", "pending_review", "published", "rejected", "archived"]))]
    pub status: Option<String>,
    pub q: Option<String>,
    pub mentor_id: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Serialize)]
pub struct KartuAdmin {
    #[serde(flatten)]
    pub kartu: KartuKursus,
    pub rejection_note: Option<String>,
}

pub async fn admin_index(
    _user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Query(saringan): Query<SaringanAdmin>,
) -> laravel::Result<Json<laravel::pagination::Paginator<KartuAdmin>>> {
    let page = actions::daftar_kursus_admin(&actions::SaringanKursusAdmin {
        status: saringan
            .status
            .as_deref()
            .and_then(super::super::domain::StatusKursus::dari_str),
        q: saringan.q.clone(),
        mentor_id: saringan.mentor_id,
        limit: saringan.limit.unwrap_or(20),
    })
    .await
    .map_err(ke_galat_framework)?;
    let names = nama_kategori(page.items()).await?;
    let mentors = nama_mentor(page.items()).await?;
    let tautan = tautan_kartu(page.items(), &*penyimpan).await;
    Ok(Json(page.map(|c| {
        let name = c
            .category_id
            .and_then(|id| names.get(&id))
            .map(String::as_str)
            .unwrap_or("-");
        KartuAdmin {
            kartu: kartu(
                &c,
                name,
                mentor_dari(&mentors, &c),
                tautan.get(&c.id).cloned().flatten(),
            ),
            rejection_note: c.rejection_note.clone(),
        }
    })))
}

pub async fn messages_show(
    user: Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let (welcome, congrats) = actions::ambil_pesan(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "welcomeMessage": welcome,
        "congratsMessage": congrats,
    })))
}

pub async fn messages_update(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<PesanMasuk>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let (welcome, congrats) = actions::simpan_pesan(&pelaku(&me), id, &input.welcome_message, &input.congrats_message)
        .await
        .map_err(ke_galat_framework)
        .map(|c: Course| (c.welcome_message, c.congrats_message))?;
    Ok(Json(serde_json::json!({
        "welcomeMessage": welcome,
        "congratsMessage": congrats,
    })))
}
