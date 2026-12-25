//! Halaman web Inertia modul katalog: publik, mentor, dan admin.
//! Handler tipis — semua membaca/mengubah data lewat `actions` modul ini.
//! Daftar kursus publik (`GET /courses`) TIDAK di sini: pemiliknya modul
//! pencarian (`cari_kursus`), karena katalog tidak boleh mengimpor modul
//! yang lebih lanjut. Ulasan kursus (milik sosial, modul lebih lanjut)
//! disambung lewat kontrak kernel `PenyediaUlasan`.

use std::collections::HashMap;

use laravel::auth::Authenticate;
use laravel::container::Inject;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::routing::Router;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::json;

use super::super::actions::{self, Pelaku};
use super::super::domain::{BahasaKursus, JenisLecture, JenisSoal, StatusArtikel, StatusKursus, TingkatKursus};
use super::super::models::{ArticlePolicy, CouponPolicy, Course, CoursePolicy, Lecture, Section, SubSection};
use super::articles::{LimitQuery, SimpanArtikel, UbahArtikel};
use super::categories::{SimpanKategori, UbahKategori};
use super::coupons::{SimpanKupon, UbahKupon};
use super::course_submissions::{TolakMasuk, UnggulanMasuk};
use super::courses::{PesanMasuk, SaringanAdmin, SaringanMentor, SimpanKursus, TemplateMasuk, UbahKursus};
use super::lecture_quizzes::SimpanKuis;
use super::lectures::{SimpanLecture, UbahLecture};
use super::sections::{SimpanBab, UbahBab};
use super::tautan_media;
use super::{pastikan_kepemilikan_artikel, pastikan_kepemilikan_kupon, pastikan_kepemilikan_kursus};
use crate::adaptor::galat::ke_galat_framework;
use crate::http::middleware::{PeranMinimum, require_role};
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::penyedia_enrollment::PenyediaEnrollment;
use crate::kernel::kontrak::penyedia_ulasan::{PenyediaUlasan, UlasanTampil};
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::actions as identitas_actions;
use crate::modules::identitas::models::{Role, User};

// ---------------------------------------------------------------------------
// Pembantu
// ---------------------------------------------------------------------------

/// Pelaku dari peran pengguna terautentik (admin hanya bila peran admin).
fn pelaku_peran(user: &User) -> Pelaku {
    Pelaku {
        user_id: user.id,
        admin: user.role == Role::Admin,
    }
}

fn mentor_saja(user: &User) -> laravel::Result<()> {
    if matches!(user.role, Role::Mentor | Role::Creator | Role::Admin) {
        Ok(())
    } else {
        Err(ke_galat_framework(Galat::baru(
            JenisGalat::TidakBerizin,
            "Khusus mentor",
        )))
    }
}

fn penulis_saja(user: &User) -> laravel::Result<()> {
    if matches!(user.role, Role::Writer | Role::Admin) {
        Ok(())
    } else {
        Err(ke_galat_framework(Galat::baru(
            JenisGalat::TidakBerizin,
            "Khusus penulis",
        )))
    }
}

fn admin_saja(user: &User) -> laravel::Result<()> {
    if user.role == Role::Admin {
        Ok(())
    } else {
        Err(ke_galat_framework(Galat::baru(
            JenisGalat::TidakBerizin,
            "Khusus admin",
        )))
    }
}

/// Galat proses pada form: kembali ke halaman asal dengan pesan terbaca
/// (banner `error` dari shared props).
fn kembali_gagal(galat: Galat) -> Redirect {
    Redirect::back().with("error", galat.pesan)
}

fn builder_url(course_id: u64) -> String {
    format!("/mentor/courses/{course_id}")
}

async fn peta_nama_kategori(courses: &[Course]) -> laravel::Result<HashMap<u64, String>> {
    let ids: Vec<u64> = courses.iter().filter_map(|c| c.category_id).collect();
    let kategori = actions::kategori_berdasarkan_id(&ids)
        .await
        .map_err(ke_galat_framework)?;
    Ok(kategori.into_iter().map(|k| (k.id, k.name)).collect())
}

/// Nama mentor per id pengguna (satu kueri batch lewat API publik identitas).
async fn peta_nama_mentor(courses: &[Course]) -> laravel::Result<HashMap<u64, String>> {
    let ids: Vec<u64> = courses.iter().map(|c| c.mentor_id).collect();
    identitas_actions::nama_pengguna(&ids).await
}

// ---------------------------------------------------------------------------
// DTO halaman (camelCase)
// ---------------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KategoriHalaman {
    pub id: u64,
    pub name: String,
    pub slug: String,
    pub description: String,
}

fn kategori_dto(k: &super::super::models::Category) -> KategoriHalaman {
    KategoriHalaman {
        id: k.id,
        name: k.name.clone(),
        slug: k.slug.clone(),
        description: k.description.clone(),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KartuKursusHalaman {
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
    /// Kontrak nama mentor belum ada — fallback katalog, sama dengan
    /// halaman detail (`mentor_name: "Mentor"`).
    pub mentor_name: String,
    pub category_id: Option<u64>,
    pub category_name: String,
    pub has_thumbnail: bool,
    pub thumbnail_url: Option<String>,
    pub featured: bool,
    pub rejection_note: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

fn kartu_dto(
    course: &Course,
    category_name: &str,
    mentor_name: &str,
    thumbnail_url: Option<String>,
) -> KartuKursusHalaman {
    KartuKursusHalaman {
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
        thumbnail_url,
        featured: course.featured,
        rejection_note: course.rejection_note.clone(),
        created_at: course.created_at,
        updated_at: course.updated_at,
    }
}

async fn kartu_list(courses: &[Course], penyimpan: &dyn Penyimpan) -> laravel::Result<Vec<KartuKursusHalaman>> {
    let names = peta_nama_kategori(courses).await?;
    let mentors = peta_nama_mentor(courses).await?;
    let mut hasil = Vec::with_capacity(courses.len());
    for c in courses {
        let name = c
            .category_id
            .and_then(|id| names.get(&id))
            .map(String::as_str)
            .unwrap_or("-");
        let mentor = mentors.get(&c.mentor_id).map(String::as_str).unwrap_or("Mentor");
        let thumbnail_url = tautan_media(penyimpan, &c.thumbnail_key).await;
        hasil.push(kartu_dto(c, name, mentor, thumbnail_url));
    }
    Ok(hasil)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LectureHalaman {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub duration_sec: i64,
    pub has_video: bool,
    pub sub_section_id: Option<u64>,
    pub is_preview: bool,
    pub section_id: u64,
    pub course_id: u64,
    pub content_body: Option<String>,
    pub video_key: String,
    pub material_key: String,
    pub material_name: Option<String>,
    pub material_downloadable: bool,
}

fn lecture_dto(l: &Lecture) -> LectureHalaman {
    LectureHalaman {
        id: l.id,
        title: l.title.clone(),
        lecture_type: l.lecture_type.clone(),
        order: l.order,
        duration_sec: l.duration_sec,
        has_video: !l.video_key.is_empty(),
        sub_section_id: l.sub_section_id,
        is_preview: l.is_preview,
        section_id: l.section_id,
        course_id: l.course_id,
        content_body: l.content_body.clone(),
        video_key: l.video_key.clone(),
        material_key: l.material_key.clone(),
        material_name: l.material_name.clone(),
        material_downloadable: l.material_downloadable,
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SubBabHalaman {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub lectures: Vec<LectureHalaman>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BabHalaman {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub lectures: Vec<LectureHalaman>,
    pub subsections: Vec<SubBabHalaman>,
}

fn bab_list(kurikulum: &actions::KurikulumKursus) -> Vec<BabHalaman> {
    kurikulum
        .sections
        .iter()
        .map(|section| BabHalaman {
            id: section.id,
            title: section.title.clone(),
            order: section.order,
            lectures: kurikulum
                .lectures
                .iter()
                .filter(|l| l.section_id == section.id && l.sub_section_id.is_none())
                .map(lecture_dto)
                .collect(),
            subsections: kurikulum
                .subsections
                .iter()
                .filter(|s| s.section_id == section.id)
                .map(|s| SubBabHalaman {
                    id: s.id,
                    title: s.title.clone(),
                    order: s.order,
                    lectures: kurikulum
                        .lectures
                        .iter()
                        .filter(|l| l.sub_section_id == Some(s.id))
                        .map(lecture_dto)
                        .collect(),
                })
                .collect(),
        })
        .collect()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetailPublikHalaman {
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
    pub students_count: i64,
    pub rating_avg: f64,
    pub rating_count: i64,
    pub is_free: bool,
    pub mentor_name: String,
    pub category_id: Option<u64>,
    pub category_name: String,
    pub featured: bool,
    pub created_at: Timestamp,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TemplateHalaman {
    pub image_key: String,
    pub name_x: f64,
    pub name_y: f64,
    pub code_x: f64,
    pub code_y: f64,
    pub name_font_size: Option<f64>,
    pub code_font_size: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KursusBuilderHalaman {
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
    pub category_id: Option<u64>,
    pub welcome_message: String,
    pub congrats_message: String,
    pub certificate_template: Option<TemplateHalaman>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SoalHalaman {
    pub prompt: String,
    pub question_type: String,
    pub options: Option<Vec<String>>,
    pub answer_index: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KuisHalaman {
    pub lecture_id: u64,
    pub pass_score: i64,
    pub max_attempts: i64,
    pub show_answers: bool,
    pub questions: Vec<SoalHalaman>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtikelHalaman {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub excerpt: String,
    pub content: String,
    pub cover_url: Option<String>,
    pub status: String,
    pub published_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

fn artikel_dto(a: &super::super::models::Article, tanpa_isi: bool) -> ArtikelHalaman {
    ArtikelHalaman {
        id: a.id,
        title: a.title.clone(),
        slug: a.slug.clone(),
        excerpt: a.excerpt.clone(),
        content: if tanpa_isi { String::new() } else { a.content.clone() },
        cover_url: a.cover_url.clone(),
        status: a.status.clone(),
        published_at: a.published_at,
        created_at: a.created_at,
        updated_at: a.updated_at,
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KuponHalaman {
    pub id: u64,
    pub code: String,
    pub discount_type: String,
    pub discount_value: i64,
    pub max_uses: i64,
    pub used_count: i64,
    pub valid_until: Option<Timestamp>,
    pub is_active: bool,
    pub course_ids: Vec<u64>,
    pub course_titles: Vec<String>,
    pub created_at: Timestamp,
    /// Pemilik kupon (diisi halaman admin; halaman mentor tidak perlu).
    pub mentor_id: Option<u64>,
    pub mentor_name: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpsiKursus {
    pub id: u64,
    pub title: String,
    pub status: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UlasanHalaman {
    pub rating: i64,
    pub review: String,
    pub mentor_reply: String,
    pub author_name: String,
    pub created_at: Timestamp,
}

/// Ulasan kursus lewat kontrak kernel penyedia ulasan (best-effort:
/// kegagalan kontrak tidak menggagalkan halaman detail).
async fn ulasan_kursus(course_id: u64) -> Vec<UlasanHalaman> {
    let tampil: Vec<UlasanTampil> = match laravel::resolve::<dyn PenyediaUlasan>().await {
        Ok(penyedia) => penyedia.daftar_ulasan_kursus(course_id).await.unwrap_or_default(),
        Err(_) => Vec::new(),
    };
    tampil
        .into_iter()
        .map(|u| UlasanHalaman {
            rating: u.rating,
            review: u.review,
            mentor_reply: u.mentor_reply,
            author_name: u.author_name,
            created_at: u.created_at,
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Publik
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct EnrollmentHalaman {
    id: u64,
    course_id: u64,
    progress_percent: i64,
}

pub async fn kursus_detail(
    penyimpan: Inject<dyn Penyimpan>,
    penyedia_enrollment: Inject<dyn PenyediaEnrollment>,
    Params(slug): Params<String>,
    request: Request,
) -> laravel::Result<Page> {
    let course = actions::ambil_kursus_publik(&slug)
        .await
        .map_err(ke_galat_framework)?
        .ok_or_else(|| ke_galat_framework(Galat::baru(JenisGalat::TidakAda, "Course tidak ditemukan")))?;
    let user: Option<User> = request.user().await?;
    let initial_enrollment = match user {
        Some(me) => penyedia_enrollment
            .cek_enrollment(me.id, course.id)
            .await
            .ok()
            .flatten()
            .map(|e| EnrollmentHalaman {
                id: e.id,
                course_id: e.course_id,
                progress_percent: e.progress_percent,
            }),
        None => None,
    };
    let kurikulum = actions::kurikulum_kursus(course.id).await.map_err(ke_galat_framework)?;
    let names = peta_nama_kategori(std::slice::from_ref(&course)).await?;
    let mentors = peta_nama_mentor(std::slice::from_ref(&course)).await?;
    let category_name = course
        .category_id
        .and_then(|id| names.get(&id))
        .map(String::as_str)
        .unwrap_or("-")
        .to_owned();
    let detail = DetailPublikHalaman {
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
        thumbnail_url: tautan_media(&*penyimpan, &course.thumbnail_key).await,
        promo_video_key: course.promo_video_key.clone(),
        promo_video_url: tautan_media(&*penyimpan, &course.promo_video_key).await,
        students_count: course.students_count,
        rating_avg: course.rating_avg,
        rating_count: course.rating_count,
        is_free: course.price == 0,
        mentor_name: mentors
            .get(&course.mentor_id)
            .cloned()
            .unwrap_or_else(|| "Mentor".to_owned()),
        category_id: course.category_id,
        category_name,
        featured: course.featured,
        created_at: course.created_at,
    };
    Ok(inertia::render(
        "Public/CourseDetail",
        props! {
            course => detail,
            curriculum => bab_list(&kurikulum),
            ulasan => ulasan_kursus(course.id).await,
            slug,
            initialEnrollment => initial_enrollment,
        },
    ))
}

pub async fn artikel_index(Query(saringan): Query<LimitQuery>) -> laravel::Result<Page> {
    let page = actions::daftar_artikel_publik(saringan.limit.unwrap_or(20))
        .await
        .map_err(ke_galat_framework)?;
    let articles: Vec<ArtikelHalaman> = page.items().iter().map(|a| artikel_dto(a, true)).collect();
    Ok(inertia::render(
        "Public/Blog",
        props! {
            articles,
            total => page.total(),
        },
    ))
}

#[laravel::query]
pub struct PratinjauArtikelQuery {
    /// `?preview=1` membuka artikel apa pun (termasuk draf) untuk admin.
    pub preview: Option<String>,
}

/// GET /artikel/{slug} — publik hanya untuk artikel terbit. Dengan
/// `?preview=1` dan sesi admin, artikel status apa pun boleh tampil;
/// pengguna lain tetap diperlakukan seperti publik (draf tetap 404).
pub async fn artikel_show(
    Params(slug): Params<String>,
    Query(query): Query<PratinjauArtikelQuery>,
    request: Request,
) -> laravel::Result<Page> {
    let pratinjau = if query.preview.as_deref() == Some("1") {
        let user: Option<User> = request.user().await?;
        user.is_some_and(|u| u.role == Role::Admin)
    } else {
        false
    };
    let article = if pratinjau {
        actions::ambil_artikel_berdasarkan_slug(&slug)
            .await
            .map_err(ke_galat_framework)?
    } else {
        actions::ambil_artikel_publik(&slug).await.map_err(ke_galat_framework)?
    };
    Ok(inertia::render(
        "Public/BlogPost",
        props! {
            article => artikel_dto(&article, false),
            preview => pratinjau,
        },
    ))
}

pub async fn bootcamp() -> laravel::Result<Page> {
    Ok(inertia::render("Public/Bootcamp", ()))
}

/// Beranda aplikasi (`GET /`): hero pencarian, kursus unggulan/terbaru,
/// kategori, dan artikel — semua data dari actions katalog sendiri
/// (tanpa lintas modul). Statistik hanya yang murah: total kursus terbit
/// diambil dari total query terbaru, jumlah kategori dari daftar kategori.
pub async fn beranda(penyimpan: Inject<dyn Penyimpan>) -> laravel::Result<Page> {
    // Unggulan: kursus featured; bila belum ada, fallback terpopuler.
    let unggulan = actions::daftar_kursus_publik(&actions::SaringanKursusPublik {
        featured: Some(true),
        sort: Some("popular".to_owned()),
        limit: 8,
        ..Default::default()
    })
    .await
    .map_err(ke_galat_framework)?;
    let populer_fallback = if unggulan.items().is_empty() {
        Some(
            actions::daftar_kursus_publik(&actions::SaringanKursusPublik {
                sort: Some("popular".to_owned()),
                limit: 8,
                ..Default::default()
            })
            .await
            .map_err(ke_galat_framework)?,
        )
    } else {
        None
    };
    let unggulan_rows: &[Course] = match &populer_fallback {
        Some(populer) => populer.items(),
        None => unggulan.items(),
    };

    // Terbaru (urutan created_at desc); total query ini = total kursus terbit.
    let terbaru = actions::daftar_kursus_publik(&actions::SaringanKursusPublik {
        limit: 4,
        ..Default::default()
    })
    .await
    .map_err(ke_galat_framework)?;

    let kategori = actions::daftar_kategori().await.map_err(ke_galat_framework)?;
    let artikel = actions::daftar_artikel_publik(3).await.map_err(ke_galat_framework)?;
    let stats = json!({
        "courses": terbaru.total(),
        "categories": kategori.len(),
    });

    Ok(inertia::render(
        "Public/Home",
        props! {
            featured => kartu_list(unggulan_rows, &*penyimpan).await?,
            terbaru => kartu_list(terbaru.items(), &*penyimpan).await?,
            categories => kategori.iter().map(kategori_dto).collect::<Vec<_>>(),
            articles => artikel.items().iter().map(|a| artikel_dto(a, true)).collect::<Vec<_>>(),
            stats,
        },
    ))
}

// ---------------------------------------------------------------------------
// Mentor: dashboard, daftar, builder, kupon
// ---------------------------------------------------------------------------

pub async fn mentor_dashboard(user: Authenticated<User>, penyimpan: Inject<dyn Penyimpan>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let pelaku = pelaku_peran(&me);
    let page = actions::daftar_kursus_milik(&pelaku, None, 50)
        .await
        .map_err(ke_galat_framework)?;
    let rows = page.items();
    let students: i64 = rows.iter().map(|c| c.students_count).sum();
    let published = rows.iter().filter(|c| c.status == "published").count() as u64;
    let archived = rows.iter().filter(|c| c.status == "archived").count() as u64;
    let rating_sum: f64 = rows.iter().map(|c| c.rating_avg * c.rating_count.max(0) as f64).sum();
    let rating_count: i64 = rows.iter().map(|c| c.rating_count.max(0)).sum();
    let avg_rating = if rating_count > 0 {
        rating_sum / rating_count as f64
    } else {
        0.0
    };
    let stats = json!({
        "students": students,
        "coursesPublished": published,
        "coursesTotal": page.total(),
        "coursesArchived": archived,
        "avgRating": avg_rating,
        // Milik belajar/sosial — belum terhubung.
        "completionRate": null,
        "unansweredQuestions": null,
    });
    Ok(inertia::render(
        "Mentor/Dashboard",
        props! {
            stats,
            courses => kartu_list(rows, &*penyimpan).await?,
        },
    ))
}

pub async fn mentor_kursus(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Query(saringan): Query<SaringanMentor>,
) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let page = actions::daftar_kursus_milik(
        &pelaku_peran(&me),
        saringan.status.as_deref().and_then(StatusKursus::dari_str),
        saringan.limit.unwrap_or(20),
    )
    .await
    .map_err(ke_galat_framework)?;
    let kategori = actions::daftar_kategori().await.map_err(ke_galat_framework)?;
    Ok(inertia::render(
        "Mentor/Kursus",
        props! {
            courses => kartu_list(page.items(), &*penyimpan).await?,
            total => page.total(),
            categories => kategori.iter().map(kategori_dto).collect::<Vec<_>>(),
            filters => json!({ "status": saringan.status.clone() }),
        },
    ))
}

pub async fn mentor_builder(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    pastikan_kepemilikan_kursus(&me, course_id, CoursePolicy::view).await?;
    let pelaku = pelaku_peran(&me);
    let course = actions::ambil_kursus_milik(course_id, &pelaku, pelaku.admin)
        .await
        .map_err(ke_galat_framework)?;
    let kurikulum = actions::kurikulum_kursus(course.id).await.map_err(ke_galat_framework)?;
    let mut quizzes = Vec::new();
    for lecture in &kurikulum.lectures {
        if lecture.lecture_type != "quiz" {
            continue;
        }
        if let Some(kuis) = actions::ambil_kuis(&pelaku, lecture.id)
            .await
            .map_err(ke_galat_framework)?
        {
            quizzes.push(KuisHalaman {
                lecture_id: lecture.id,
                pass_score: kuis.quiz.pass_score,
                max_attempts: kuis.quiz.max_attempts,
                show_answers: kuis.quiz.show_answers,
                questions: kuis
                    .questions
                    .iter()
                    .map(|q| SoalHalaman {
                        prompt: q.prompt.clone(),
                        question_type: q.question_type.clone(),
                        options: q.options.as_ref().map(|o| o.0.clone()),
                        answer_index: q.answer_index,
                    })
                    .collect(),
            });
        }
    }
    let kelengkapan = actions::kelengkapan_kursus(course_id, &pelaku)
        .await
        .map_err(ke_galat_framework)?;
    let (welcome, congrats) = actions::ambil_pesan(&pelaku, course_id)
        .await
        .map_err(ke_galat_framework)?;
    let kategori = actions::daftar_kategori().await.map_err(ke_galat_framework)?;
    let template = actions::template_tersimpan(&course).map(|t| TemplateHalaman {
        image_key: t.image_key.clone(),
        name_x: t.nama_x,
        name_y: t.nama_y,
        code_x: t.kode_x,
        code_y: t.kode_y,
        name_font_size: t.nama_font_size,
        code_font_size: t.kode_font_size,
    });
    let builder = KursusBuilderHalaman {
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
        thumbnail_url: tautan_media(&*penyimpan, &course.thumbnail_key).await,
        promo_video_key: course.promo_video_key.clone(),
        promo_video_url: tautan_media(&*penyimpan, &course.promo_video_key).await,
        featured: course.featured,
        students_count: course.students_count,
        rating_count: course.rating_count,
        rating_avg: course.rating_avg,
        rejection_note: course.rejection_note.clone(),
        category_id: course.category_id,
        welcome_message: course.welcome_message.clone(),
        congrats_message: course.congrats_message.clone(),
        certificate_template: template,
        created_at: course.created_at,
        updated_at: course.updated_at,
    };
    Ok(inertia::render(
        "Mentor/KursusBuilder",
        props! {
            course => builder,
            curriculum => bab_list(&kurikulum),
            quizzes,
            completeness => json!({
                "items": kelengkapan.items.iter().map(|i| json!({
                    "key": i.kunci, "label": i.label, "done": i.selesai,
                })).collect::<Vec<_>>(),
                "ready": kelengkapan.siap,
            }),
            messages => json!({
                "welcomeMessage": welcome,
                "congratsMessage": congrats,
            }),
            categories => kategori.iter().map(kategori_dto).collect::<Vec<_>>(),
        },
    ))
}

pub async fn mentor_kupon(user: Authenticated<User>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let (rows, total) = actions::daftar_kupon(Some(me.id), 50)
        .await
        .map_err(ke_galat_framework)?;
    let page = actions::daftar_kursus_milik(&pelaku_peran(&me), None, 50)
        .await
        .map_err(ke_galat_framework)?;
    let titles: HashMap<u64, String> = page.items().iter().map(|c| (c.id, c.title.clone())).collect();
    let coupons: Vec<KuponHalaman> = rows
        .iter()
        .map(|k| {
            let c = &k.kupon;
            KuponHalaman {
                id: c.id,
                code: c.code.clone(),
                discount_type: c.discount_type.clone(),
                discount_value: c.discount_value,
                max_uses: c.max_uses,
                used_count: c.used_count,
                valid_until: c.valid_until,
                is_active: c.is_active,
                course_titles: k
                    .course_ids
                    .iter()
                    .map(|id| titles.get(id).cloned().unwrap_or_else(|| format!("Kursus #{id}")))
                    .collect(),
                course_ids: k.course_ids.clone(),
                created_at: c.created_at,
                mentor_id: None,
                mentor_name: None,
            }
        })
        .collect();
    let opsi: Vec<OpsiKursus> = page
        .items()
        .iter()
        .map(|c| OpsiKursus {
            id: c.id,
            title: c.title.clone(),
            status: c.status.clone(),
        })
        .collect();
    Ok(inertia::render(
        "Mentor/Kupon",
        props! {
            coupons,
            total,
            courses => opsi,
        },
    ))
}

// ---------------------------------------------------------------------------
// Admin: moderasi kursus, kategori, artikel
// ---------------------------------------------------------------------------

pub async fn admin_kursus(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Query(saringan): Query<SaringanAdmin>,
) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    let page = actions::daftar_kursus_admin(&actions::SaringanKursusAdmin {
        status: saringan.status.as_deref().and_then(StatusKursus::dari_str),
        q: saringan.q.clone(),
        mentor_id: saringan.mentor_id,
        limit: saringan.limit.unwrap_or(50),
    })
    .await
    .map_err(ke_galat_framework)?;
    Ok(inertia::render(
        "Admin/KursusModerasi",
        props! {
            courses => kartu_list(page.items(), &*penyimpan).await?,
            total => page.total(),
            filters => json!({ "status": saringan.status.clone(), "q": saringan.q.clone().unwrap_or_default() }),
        },
    ))
}

pub async fn admin_kategori(user: Authenticated<User>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    let kategori = actions::daftar_kategori().await.map_err(ke_galat_framework)?;
    Ok(inertia::render(
        "Admin/Kategori",
        props! {
            categories => kategori.iter().map(kategori_dto).collect::<Vec<_>>(),
        },
    ))
}

pub async fn admin_artikel(user: Authenticated<User>, Query(saringan): Query<LimitQuery>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    penulis_saja(&me)?;
    let page = actions::daftar_artikel_admin(saringan.limit.unwrap_or(50))
        .await
        .map_err(ke_galat_framework)?;
    Ok(inertia::render(
        "Admin/Artikel",
        props! {
            articles => page.items().iter().map(|a| artikel_dto(a, true)).collect::<Vec<_>>(),
            total => page.total(),
        },
    ))
}

/// Opsi pemilik kupon di form admin (id + nama mentor).
#[derive(Serialize)]
pub struct OpsiMentor {
    pub id: u64,
    pub name: String,
}

/// GET /admin/kupon (admin) — semua kupon + opsi cakupan kursus & mentor.
pub async fn admin_kupon(user: Authenticated<User>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    let (rows, total) = actions::daftar_kupon(None, 100).await.map_err(ke_galat_framework)?;
    let kursus = actions::daftar_kursus_admin(&actions::SaringanKursusAdmin {
        status: None,
        q: None,
        mentor_id: None,
        limit: 200,
    })
    .await
    .map_err(ke_galat_framework)?;
    let titles: HashMap<u64, String> = kursus.items().iter().map(|c| (c.id, c.title.clone())).collect();
    let mentors = identitas_actions::daftar_pengguna(Some(Role::Mentor), None, Some(1), Some(100)).await?;
    let mentor_names: HashMap<u64, String> = mentors.items.iter().map(|u| (u.id, u.name.clone())).collect();
    let coupons: Vec<KuponHalaman> = rows
        .iter()
        .map(|k| {
            let c = &k.kupon;
            KuponHalaman {
                id: c.id,
                code: c.code.clone(),
                discount_type: c.discount_type.clone(),
                discount_value: c.discount_value,
                max_uses: c.max_uses,
                used_count: c.used_count,
                valid_until: c.valid_until,
                is_active: c.is_active,
                course_titles: k
                    .course_ids
                    .iter()
                    .map(|id| titles.get(id).cloned().unwrap_or_else(|| format!("Kursus #{id}")))
                    .collect(),
                course_ids: k.course_ids.clone(),
                created_at: c.created_at,
                mentor_id: Some(c.mentor_id),
                mentor_name: mentor_names.get(&c.mentor_id).cloned(),
            }
        })
        .collect();
    let opsi: Vec<OpsiKursus> = kursus
        .items()
        .iter()
        .map(|c| OpsiKursus {
            id: c.id,
            title: c.title.clone(),
            status: c.status.as_str().to_owned(),
        })
        .collect();
    let mentor_opsi: Vec<OpsiMentor> = mentors
        .items
        .iter()
        .map(|u| OpsiMentor {
            id: u.id,
            name: u.name.clone(),
        })
        .collect();
    Ok(inertia::render(
        "Admin/Kupon",
        props! {
            coupons,
            total,
            courses => opsi,
            mentors => mentor_opsi,
        },
    ))
}

pub async fn admin_artikel_baru(user: Authenticated<User>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    penulis_saja(&me)?;
    Ok(inertia::render(
        "Admin/ArtikelEditor",
        props! {
            article => Option::<ArtikelHalaman>::None,
        },
    ))
}

pub async fn admin_artikel_edit(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    penulis_saja(&me)?;
    let article = actions::ambil_artikel(id).await.map_err(ke_galat_framework)?;
    Ok(inertia::render(
        "Admin/ArtikelEditor",
        props! {
            article => artikel_dto(&article, false),
        },
    ))
}

// ---------------------------------------------------------------------------
// Form mentor: kursus
// ---------------------------------------------------------------------------

pub async fn kursus_store(user: Authenticated<User>, Valid(input): Valid<SimpanKursus>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::buat_kursus(
        &pelaku_peran(&me),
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
    {
        Ok(course) => Ok(Redirect::to(builder_url(course.id)).with("success", "Kursus dibuat.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_update(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<UbahKursus>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    pastikan_kepemilikan_kursus(&me, course_id, CoursePolicy::update).await?;
    match actions::ubah_kursus(
        &pelaku_peran(&me),
        course_id,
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
    {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Kursus disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_destroy(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    pastikan_kepemilikan_kursus(&me, course_id, CoursePolicy::delete).await?;
    match actions::hapus_kursus(&pelaku_peran(&me), course_id).await {
        Ok(()) => Ok(Redirect::to("/mentor/kursus").with("success", "Kursus dihapus.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_submit(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::ajukan_review(&pelaku_peran(&me), course_id).await {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Kursus diajukan untuk ditinjau.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_unpublish(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::tarik_terbit(&pelaku_peran(&me), course_id).await {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Kursus ditarik dari terbit.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_archive(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::arsipkan(&pelaku_peran(&me), course_id).await {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Kursus diarsipkan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_unarchive(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::batal_arsip(&pelaku_peran(&me), course_id).await {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Arsip dibatalkan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_duplicate(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    pastikan_kepemilikan_kursus(&me, course_id, CoursePolicy::duplicate).await?;
    match actions::duplikat_kursus(&pelaku_peran(&me), course_id).await {
        Ok(course) => Ok(Redirect::to(builder_url(course.id)).with("success", "Kursus diduplikasi.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn certificate_put(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<TemplateMasuk>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let template = super::super::domain::TemplateSertifikat {
        image_key: input.image_key,
        nama_x: input.name_x,
        nama_y: input.name_y,
        kode_x: input.code_x,
        kode_y: input.code_y,
        nama_font_size: input.name_font_size,
        kode_font_size: input.code_font_size,
    };
    match actions::pasang_template_sertifikat(&pelaku_peran(&me), course_id, &template).await {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Template sertifikat disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn certificate_delete(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::hapus_template_sertifikat(&pelaku_peran(&me), course_id).await {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Template sertifikat dihapus.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn messages_update(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<PesanMasuk>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::simpan_pesan(
        &pelaku_peran(&me),
        course_id,
        &input.welcome_message,
        &input.congrats_message,
    )
    .await
    {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Pesan disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

// ---------------------------------------------------------------------------
// Form mentor: kurikulum
// ---------------------------------------------------------------------------

pub async fn section_store(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<SimpanBab>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::buat_section(&pelaku_peran(&me), course_id, &input.title, input.order).await {
        Ok(_) => Ok(Redirect::to(builder_url(course_id)).with("success", "Bab ditambahkan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn section_update(
    user: Authenticated<User>,
    Params(section_id): Params<u64>,
    Valid(input): Valid<UbahBab>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::ubah_section(
        &pelaku_peran(&me),
        section_id,
        input.title.present().map(String::as_str),
        input.order.present().copied(),
    )
    .await
    {
        Ok(section) => Ok(Redirect::to(builder_url(section.course_id)).with("success", "Bab disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn section_destroy(user: Authenticated<User>, Params(section_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let course_id = Section::find(section_id).await?.map(|s| s.course_id);
    match actions::hapus_section(&pelaku_peran(&me), section_id).await {
        Ok(()) => match course_id {
            Some(id) => Ok(Redirect::to(builder_url(id)).with("success", "Bab dihapus.")),
            None => Ok(Redirect::back().with("success", "Bab dihapus.")),
        },
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn subsection_store(
    user: Authenticated<User>,
    Params(section_id): Params<u64>,
    Valid(input): Valid<SimpanBab>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::buat_subsection(&pelaku_peran(&me), section_id, &input.title, input.order).await {
        Ok(sub) => Ok(Redirect::to(builder_url(sub.course_id)).with("success", "Sub-bab ditambahkan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn subsection_update(
    user: Authenticated<User>,
    Params(subsection_id): Params<u64>,
    Valid(input): Valid<UbahBab>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::ubah_subsection(
        &pelaku_peran(&me),
        subsection_id,
        input.title.present().map(String::as_str),
        input.order.present().copied(),
    )
    .await
    {
        Ok(sub) => Ok(Redirect::to(builder_url(sub.course_id)).with("success", "Sub-bab disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn subsection_destroy(
    user: Authenticated<User>,
    Params(subsection_id): Params<u64>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let course_id = SubSection::find(subsection_id).await?.map(|s| s.course_id);
    match actions::hapus_subsection(&pelaku_peran(&me), subsection_id).await {
        Ok(()) => match course_id {
            Some(id) => Ok(Redirect::to(builder_url(id)).with("success", "Sub-bab dihapus.")),
            None => Ok(Redirect::back().with("success", "Sub-bab dihapus.")),
        },
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn lecture_store(
    user: Authenticated<User>,
    Params(section_id): Params<u64>,
    Valid(input): Valid<SimpanLecture>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::buat_lecture(
        &pelaku_peran(&me),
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
    {
        Ok(lecture) => Ok(Redirect::to(builder_url(lecture.course_id)).with("success", "Materi ditambahkan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn lecture_update(
    user: Authenticated<User>,
    Params(lecture_id): Params<u64>,
    Valid(input): Valid<UbahLecture>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::ubah_lecture(
        &pelaku_peran(&me),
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
    {
        Ok(lecture) => Ok(Redirect::to(builder_url(lecture.course_id)).with("success", "Materi disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn lecture_destroy(user: Authenticated<User>, Params(lecture_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let course_id = Lecture::find(lecture_id).await?.map(|l| l.course_id);
    match actions::hapus_lecture(&pelaku_peran(&me), lecture_id).await {
        Ok(()) => match course_id {
            Some(id) => Ok(Redirect::to(builder_url(id)).with("success", "Materi dihapus.")),
            None => Ok(Redirect::back().with("success", "Materi dihapus.")),
        },
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn quiz_store(
    user: Authenticated<User>,
    Params(lecture_id): Params<u64>,
    Valid(input): Valid<SimpanKuis>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    let questions = input
        .questions
        .iter()
        .map(|s| super::super::domain::SoalBaru {
            prompt: s.prompt.clone(),
            jenis: s
                .question_type
                .as_deref()
                .and_then(JenisSoal::dari_str)
                .unwrap_or(JenisSoal::Mcq),
            opsi: s.options.clone().unwrap_or_default(),
            indeks_jawaban: s.answer_index,
        })
        .collect::<Vec<_>>();
    match actions::pasang_kuis(
        &pelaku_peran(&me),
        lecture_id,
        actions::KuisBaru {
            pass_score: input.pass_score.unwrap_or(70),
            max_attempts: input.max_attempts.unwrap_or(3),
            show_answers: input.show_answers.unwrap_or(false),
            questions,
        },
    )
    .await
    {
        Ok(lecture) => Ok(Redirect::to(builder_url(lecture.course_id)).with("success", "Kuis disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

// ---------------------------------------------------------------------------
// Form mentor: kupon
// ---------------------------------------------------------------------------

pub async fn kupon_store(user: Authenticated<User>, Valid(input): Valid<SimpanKupon>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    match actions::buat_kupon(
        me.id,
        actions::KuponBaru {
            code: input.code,
            course_ids: input.course_ids,
            jenis: super::super::domain::JenisDiskon::dari_str(&input.discount_type)
                .unwrap_or(super::super::domain::JenisDiskon::Fixed),
            nilai: input.discount_value,
            max_uses: input.max_uses.unwrap_or(0),
            valid_until: input.valid_until,
            is_active: input.is_active.unwrap_or(true),
        },
    )
    .await
    {
        Ok(_) => Ok(Redirect::to("/mentor/kupon").with("success", "Kupon dibuat.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kupon_update(
    user: Authenticated<User>,
    Params(coupon_id): Params<u64>,
    Valid(input): Valid<UbahKupon>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    pastikan_kepemilikan_kupon(&me, coupon_id, CouponPolicy::update).await?;
    match actions::ubah_kupon(
        coupon_id,
        &pelaku_peran(&me),
        actions::KuponTambal {
            nilai: input.discount_value.present().copied(),
            max_uses: input.max_uses.present().copied(),
            valid_until: if input.valid_until.is_missing() {
                None
            } else {
                Some(input.valid_until.present().copied().flatten())
            },
            is_active: input.is_active.present().copied(),
            course_ids: input.course_ids.present().cloned(),
        },
    )
    .await
    {
        Ok(_) => Ok(Redirect::to("/mentor/kupon").with("success", "Kupon disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kupon_destroy(user: Authenticated<User>, Params(coupon_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    mentor_saja(&me)?;
    pastikan_kepemilikan_kupon(&me, coupon_id, CouponPolicy::delete).await?;
    match actions::hapus_kupon(coupon_id, &pelaku_peran(&me)).await {
        Ok(()) => Ok(Redirect::to("/mentor/kupon").with("success", "Kupon dihapus.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

// ---------------------------------------------------------------------------
// Form admin: kupon
// ---------------------------------------------------------------------------

pub async fn kupon_admin_store(
    user: Authenticated<User>,
    Valid(input): Valid<SimpanKupon>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    let mentor_id = input.mentor_id.unwrap_or(me.id);
    match actions::buat_kupon(
        mentor_id,
        actions::KuponBaru {
            code: input.code,
            course_ids: input.course_ids,
            jenis: super::super::domain::JenisDiskon::dari_str(&input.discount_type)
                .unwrap_or(super::super::domain::JenisDiskon::Fixed),
            nilai: input.discount_value,
            max_uses: input.max_uses.unwrap_or(0),
            valid_until: input.valid_until,
            is_active: input.is_active.unwrap_or(true),
        },
    )
    .await
    {
        Ok(_) => Ok(Redirect::to("/admin/kupon").with("success", "Kupon dibuat.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kupon_admin_update(
    user: Authenticated<User>,
    Params(coupon_id): Params<u64>,
    Valid(input): Valid<UbahKupon>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::ubah_kupon(
        coupon_id,
        &super::pelaku_admin(&me),
        actions::KuponTambal {
            nilai: input.discount_value.present().copied(),
            max_uses: input.max_uses.present().copied(),
            valid_until: if input.valid_until.is_missing() {
                None
            } else {
                Some(input.valid_until.present().copied().flatten())
            },
            is_active: input.is_active.present().copied(),
            course_ids: input.course_ids.present().cloned(),
        },
    )
    .await
    {
        Ok(_) => Ok(Redirect::to("/admin/kupon").with("success", "Kupon disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kupon_admin_destroy(
    user: Authenticated<User>,
    Params(coupon_id): Params<u64>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::hapus_kupon(coupon_id, &super::pelaku_admin(&me)).await {
        Ok(()) => Ok(Redirect::to("/admin/kupon").with("success", "Kupon dihapus.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

// ---------------------------------------------------------------------------
// Form admin
// ---------------------------------------------------------------------------

pub async fn kursus_approve(user: Authenticated<User>, Params(course_id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::setujui_kursus(course_id).await {
        Ok(_) => Ok(Redirect::back().with("success", "Kursus disetujui dan terbit.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_reject(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<TolakMasuk>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::tolak_kursus(course_id, &input.note).await {
        Ok(_) => Ok(Redirect::back().with("success", "Kursus ditolak.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kursus_featured(
    user: Authenticated<User>,
    Params(course_id): Params<u64>,
    Valid(input): Valid<UnggulanMasuk>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::tandai_unggulan(course_id, input.featured).await {
        Ok(_) => Ok(Redirect::back().with(
            "success",
            if input.featured {
                "Kursus ditandai unggulan."
            } else {
                "Tanda unggulan dilepas."
            },
        )),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kategori_store(
    user: Authenticated<User>,
    Valid(input): Valid<SimpanKategori>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::buat_kategori(&input.name, input.description.as_deref()).await {
        Ok(_) => Ok(Redirect::to("/admin/kategori").with("success", "Kategori dibuat.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kategori_update(
    user: Authenticated<User>,
    Params(category_id): Params<u64>,
    Valid(input): Valid<UbahKategori>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::ubah_kategori(
        category_id,
        input.name.present().map(String::as_str),
        input.description.present().map(String::as_str),
    )
    .await
    {
        Ok(_) => Ok(Redirect::back().with("success", "Kategori disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn kategori_destroy(
    user: Authenticated<User>,
    Params(category_id): Params<u64>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    admin_saja(&me)?;
    match actions::hapus_kategori(category_id).await {
        Ok(()) => Ok(Redirect::back().with("success", "Kategori dihapus.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn artikel_store(user: Authenticated<User>, Valid(input): Valid<SimpanArtikel>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    penulis_saja(&me)?;
    match actions::buat_artikel(
        me.id,
        actions::ArtikelBaru {
            title: input.title,
            excerpt: input.excerpt.unwrap_or_default(),
            content: input.content,
            cover_url: input.cover_url,
            status: input
                .status
                .as_deref()
                .and_then(StatusArtikel::dari_str)
                .unwrap_or(StatusArtikel::Draft),
        },
    )
    .await
    {
        Ok(article) => Ok(Redirect::to(format!("/admin/artikel/{}", article.id)).with("success", "Artikel dibuat.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn artikel_update(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UbahArtikel>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    penulis_saja(&me)?;
    pastikan_kepemilikan_artikel(&me, id, ArticlePolicy::update).await?;
    match actions::ubah_artikel(
        id,
        actions::ArtikelTambal {
            title: input.title.present().cloned(),
            excerpt: input.excerpt.present().cloned(),
            content: input.content.present().cloned(),
            cover_url: input.cover_url.present().cloned(),
            status: input.status.present().and_then(|s| StatusArtikel::dari_str(s)),
        },
    )
    .await
    {
        Ok(_) => Ok(Redirect::to(format!("/admin/artikel/{id}")).with("success", "Artikel disimpan.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

pub async fn artikel_destroy(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    penulis_saja(&me)?;
    pastikan_kepemilikan_artikel(&me, id, ArticlePolicy::delete).await?;
    match actions::hapus_artikel(id).await {
        Ok(()) => Ok(Redirect::to("/admin/artikel").with("success", "Artikel dihapus.")),
        Err(galat) => Ok(kembali_gagal(galat)),
    }
}

// ---------------------------------------------------------------------------
// Rute halaman
// ---------------------------------------------------------------------------

/// Rute halaman web modul katalog. Didaftarkan integrator ke grup `web`;
/// `/courses` (daftar) milik pencarian — lihat catatan integrasi.
pub fn routes_halaman(route: &mut Router) {
    // Beranda aplikasi — dipasang di sini (bukan lagi redirect ke /courses).
    route.get("/", beranda);
    route.get("/courses/{slug}", kursus_detail);
    route.get("/artikel", artikel_index);
    route.get("/artikel/{slug}", artikel_show);
    route.get("/bootcamp", bootcamp);

    route
        .middleware((Authenticate, require_role(PeranMinimum::Mentor)))
        .group(|route| {
            route.get("/mentor", mentor_dashboard);
            route.get("/mentor/kursus", mentor_kursus);
            route.post("/mentor/courses", kursus_store);
            route.get("/mentor/courses/{courseId}", mentor_builder);
            route.patch("/mentor/courses/{courseId}", kursus_update);
            route.delete("/mentor/courses/{courseId}", kursus_destroy);
            route.post("/mentor/courses/{courseId}/sections", section_store);
            route.patch("/mentor/courses/sections/{sectionId}", section_update);
            route.delete("/mentor/courses/sections/{sectionId}", section_destroy);
            route.post("/mentor/courses/sections/{sectionId}/subsections", subsection_store);
            route.patch("/mentor/courses/subsections/{subsectionId}", subsection_update);
            route.delete("/mentor/courses/subsections/{subsectionId}", subsection_destroy);
            route.post("/mentor/courses/sections/{sectionId}/lectures", lecture_store);
            route.patch("/mentor/courses/lectures/{lectureId}", lecture_update);
            route.delete("/mentor/courses/lectures/{lectureId}", lecture_destroy);
            route.post("/mentor/courses/lectures/{lectureId}/quiz", quiz_store);
            route.put("/mentor/courses/{courseId}/certificate-template", certificate_put);
            route.delete("/mentor/courses/{courseId}/certificate-template", certificate_delete);
            route.patch("/mentor/courses/{courseId}/messages", messages_update);
            route.post("/mentor/courses/{courseId}/submit", kursus_submit);
            route.post("/mentor/courses/{courseId}/unpublish", kursus_unpublish);
            route.post("/mentor/courses/{courseId}/archive", kursus_archive);
            route.post("/mentor/courses/{courseId}/unarchive", kursus_unarchive);
            route.post("/mentor/courses/{courseId}/duplicate", kursus_duplicate);
            route.get("/mentor/kupon", mentor_kupon);
            route.post("/mentor/kupon", kupon_store);
            route.patch("/mentor/kupon/{couponId}", kupon_update);
            route.delete("/mentor/kupon/{couponId}", kupon_destroy);
        });

    route
        .middleware((Authenticate, require_role(PeranMinimum::Admin)))
        .group(|route| {
            route.get("/admin/kursus", admin_kursus);
            route.post("/admin/kursus/{courseId}/approve", kursus_approve);
            route.post("/admin/kursus/{courseId}/reject", kursus_reject);
            route.post("/admin/kursus/{courseId}/featured", kursus_featured);
            route.get("/admin/kupon", admin_kupon);
            route.post("/admin/kupon", kupon_admin_store);
            route.patch("/admin/kupon/{couponId}", kupon_admin_update);
            route.delete("/admin/kupon/{couponId}", kupon_admin_destroy);
            route.get("/admin/kategori", admin_kategori);
            route.post("/admin/kategori", kategori_store);
            route.patch("/admin/kategori/{categoryId}", kategori_update);
            route.delete("/admin/kategori/{categoryId}", kategori_destroy);
        });

    route
        .middleware((Authenticate, require_role(PeranMinimum::Penulis)))
        .group(|route| {
            route.get("/admin/artikel", admin_artikel);
            route.get("/admin/artikel/baru", admin_artikel_baru);
            route.get("/admin/artikel/{id}", admin_artikel_edit);
            route.post("/admin/artikel", artikel_store);
            route.patch("/admin/artikel/{id}", artikel_update);
            route.delete("/admin/artikel/{id}", artikel_destroy);
        });
}
