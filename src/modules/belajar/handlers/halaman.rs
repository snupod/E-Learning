//! Handler halaman Inertia modul belajar: daftar belajar, pemutar
//! pembelajaran, sertifikat saya, dan peserta mentor. Handler tipis atas
//! actions modul ini; tautan unduh/putar dibuat lewat kontrak kernel
//! penyimpan yang di-inject.

use laravel::auth::Authenticate;
use laravel::container::Inject;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::routing::Router;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, TugasSiswa};
use super::super::domain::{JawabanKuis, JenisSoalKuis};
use super::pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::http::middleware::{PeranMinimum, require_role};
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::penyedia_transaksi::PenyediaTransaksiPeserta;
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::QuizQuestion;

/// Umur tautan presign halaman (detik).
const TTL_TAUTAN: u64 = 3600;

async fn tautan(penyimpan: &dyn Penyimpan, key: &str) -> Option<String> {
    if key.is_empty() {
        return None;
    }
    if key.starts_with("http:") || key.starts_with("https:") {
        return Some(key.to_owned());
    }
    penyimpan.presign_download(key, TTL_TAUTAN).await.ok().map(|t| t.url)
}

fn gagal_kembali(galat: Galat) -> Redirect {
    Redirect::back().with("error", galat.pesan)
}

fn sukses_kembali(pesan: &str) -> Redirect {
    Redirect::back().with("success", pesan.to_owned())
}

// ---------------------------------------------------------------------------
// DTO daftar belajar + sertifikat ringkas
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct KursusSayaDto {
    pub enrollment_id: u64,
    pub course_id: u64,
    pub title: String,
    pub slug: String,
    pub source: String,
    pub progress_percent: i64,
    pub lecture_count: i64,
    pub last_lecture_id: Option<u64>,
    pub completed_at: Option<Timestamp>,
    pub thumbnail_url: Option<String>,
}

#[derive(Serialize)]
pub struct TransaksiDto {
    pub id: u64,
    pub order_id: String,
    pub course_id: u64,
    pub course_title: Option<String>,
    pub gross_amount: i64,
    pub status: String,
    pub created_at: Timestamp,
    pub invoice_number: Option<String>,
}

#[derive(Serialize)]
pub struct DaftarTransaksiDto {
    pub items: Vec<TransaksiDto>,
    pub total: u64,
}

#[derive(Serialize)]
pub struct SertifikatDto {
    pub id: u64,
    pub code: String,
    pub course_id: u64,
    pub course_title: Option<String>,
    pub status: String,
    pub issued_at: Timestamp,
    pub pdf_url: Option<String>,
    pub pdf_key: Option<String>,
}

async fn sertifikat_dtos(user_id: u64, penyimpan: &dyn Penyimpan) -> laravel::Result<Vec<SertifikatDto>> {
    let (rows, _total) = actions::daftar_sertifikat_saya(user_id, 1, 50)
        .await
        .map_err(ke_galat_framework)?;
    let mut hasil = Vec::new();
    for r in &rows {
        let pdf_url = match &r.certificate.pdf_key {
            Some(key) => tautan(penyimpan, key).await,
            None => None,
        };
        hasil.push(SertifikatDto {
            id: r.certificate.id,
            code: r.certificate.code.clone(),
            course_id: r.certificate.course_id,
            course_title: r.course_title.clone(),
            status: r.certificate.status.clone(),
            issued_at: r.certificate.issued_at,
            pdf_url,
            pdf_key: r.certificate.pdf_key.clone(),
        });
    }
    Ok(hasil)
}

pub async fn belajar_saya(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    transaksi: Inject<dyn PenyediaTransaksiPeserta>,
) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    let (rows, _total) = actions::daftar_enrollment_saya(me.id, 1, 50)
        .await
        .map_err(ke_galat_framework)?;
    let mut kursus = Vec::new();
    for r in &rows {
        kursus.push(KursusSayaDto {
            enrollment_id: r.enrollment.id,
            course_id: r.enrollment.course_id,
            title: r.course_title.clone(),
            slug: r.course_slug.clone(),
            source: r.enrollment.source.clone(),
            progress_percent: r.enrollment.progress_percent,
            lecture_count: r.lecture_count,
            last_lecture_id: r.enrollment.last_lecture_id,
            completed_at: r.enrollment.completed_at,
            thumbnail_url: tautan(&*penyimpan, &r.thumbnail_key).await,
        });
    }
    let sertifikat = sertifikat_dtos(me.id, &*penyimpan).await?;
    let daftar_transaksi = transaksi
        .daftar_transaksi_peserta(me.id)
        .await
        .map_err(ke_galat_framework)?;
    let transaksi = DaftarTransaksiDto {
        total: daftar_transaksi.total,
        items: daftar_transaksi
            .items
            .into_iter()
            .map(|t| TransaksiDto {
                id: t.id,
                order_id: t.order_id,
                course_id: t.course_id,
                course_title: t.course_title,
                gross_amount: t.gross_amount,
                status: t.status,
                created_at: t.created_at,
                invoice_number: t.invoice_number,
            })
            .collect(),
    };
    Ok(inertia::render(
        "Belajar/BelajarSaya",
        props! { kursus, transaksi, sertifikat },
    ))
}

// ---------------------------------------------------------------------------
// Pemutar pembelajaran
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct KursusDto {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub summary: String,
    pub mentor_name: String,
    pub thumbnail_url: Option<String>,
}

#[derive(Serialize)]
pub struct ItemRingkasDto {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub duration_sec: i64,
    pub sub_section_id: Option<u64>,
    pub is_preview: bool,
}

#[derive(Serialize)]
pub struct SubBabDto {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub items: Vec<ItemRingkasDto>,
}

#[derive(Serialize)]
pub struct BabDto {
    pub id: u64,
    pub title: String,
    pub order: i64,
    pub items: Vec<ItemRingkasDto>,
    pub subsections: Vec<SubBabDto>,
}

#[derive(Serialize)]
pub struct ProgresDto {
    pub percent: i64,
    pub done: i64,
    pub total: i64,
}

#[derive(Serialize)]
pub struct SoalDto {
    pub prompt: String,
    pub question_type: String,
    pub options: Option<Vec<String>>,
}

#[derive(Serialize)]
pub struct ReviewKuisDto {
    pub index: i64,
    pub correct: bool,
    pub correct_index: Option<i64>,
}

#[derive(Serialize)]
pub struct PercobaanKuisDto {
    pub score: i64,
    pub passed: bool,
    pub correct: i64,
    pub total: i64,
    pub status: String,
    pub review: Vec<ReviewKuisDto>,
    pub answers: Vec<serde_json::Value>,
}

#[derive(Serialize)]
pub struct KuisDto {
    pub pass_score: i64,
    pub max_attempts: i64,
    pub attempts_used: i64,
    pub attempts_left: i64,
    pub passed: bool,
    pub best_score: Option<i64>,
    pub pending_review: bool,
    pub essay_count: i64,
    pub show_answers: bool,
    pub questions: Vec<SoalDto>,
    pub percobaan_terakhir: Option<PercobaanKuisDto>,
}

#[derive(Serialize)]
pub struct ItemDetailDto {
    pub id: u64,
    pub title: String,
    pub lecture_type: String,
    pub order: i64,
    pub section_id: u64,
    pub sub_section_id: Option<u64>,
    pub duration_sec: i64,
    pub video_url: Option<String>,
    pub video_key: Option<String>,
    pub body: Option<String>,
    pub material_url: Option<String>,
    pub material_name: Option<String>,
    pub material_downloadable: bool,
    pub quiz: Option<KuisDto>,
}

#[derive(Serialize)]
pub struct SoalTugasDto {
    pub prompt: String,
    pub options: Vec<String>,
    pub is_multi: bool,
}

#[derive(Serialize)]
pub struct PengumpulanSayaDto {
    pub id: u64,
    pub text: String,
    pub file_key: Option<String>,
    pub file_name: Option<String>,
    pub status: String,
    pub score: Option<i64>,
    pub feedback: Option<String>,
    pub submitted_at: Timestamp,
    pub attempts_left: Option<i64>,
    pub passed: Option<bool>,
    pub correct: Option<i64>,
    pub total: Option<i64>,
}

#[derive(Serialize)]
pub struct TugasDto {
    pub id: u64,
    pub title: String,
    pub instructions: String,
    pub assignment_type: String,
    pub section_id: Option<u64>,
    pub sub_section_id: Option<u64>,
    pub questions: Vec<SoalTugasDto>,
    pub max_score: i64,
    pub pass_score: Option<i64>,
    pub max_attempts: Option<i64>,
    pub show_answers: Option<bool>,
    pub due_at: Option<Timestamp>,
    pub my_submission: Option<PengumpulanSayaDto>,
}

fn tugas_dto(t: &TugasSiswa) -> TugasDto {
    let a = &t.assignment;
    let is_mcq = a.assignment_type == "mcq";
    TugasDto {
        id: a.id,
        title: a.title.clone(),
        instructions: a.instructions.clone(),
        assignment_type: a.assignment_type.clone(),
        section_id: a.section_id,
        sub_section_id: a.sub_section_id,
        questions: if is_mcq {
            t.questions
                .iter()
                .map(|q| SoalTugasDto {
                    prompt: q.prompt.clone(),
                    options: q.options.as_ref().map(|o| o.0.clone()).unwrap_or_default(),
                    is_multi: q.is_multi,
                })
                .collect()
        } else {
            Vec::new()
        },
        max_score: a.max_score,
        pass_score: if is_mcq { Some(a.pass_score) } else { None },
        max_attempts: if is_mcq { Some(a.max_attempts) } else { None },
        show_answers: if is_mcq { Some(a.show_answers) } else { None },
        due_at: a.due_at,
        my_submission: t.my_submission.as_ref().map(|s| PengumpulanSayaDto {
            id: s.id,
            text: s.text.clone(),
            file_key: s.file_key.clone(),
            file_name: s.file_name.clone(),
            status: s.status.clone(),
            score: s.score,
            feedback: if s.feedback.is_empty() {
                None
            } else {
                Some(s.feedback.clone())
            },
            submitted_at: s.created_at,
            attempts_left: t.mcq_detail.as_ref().map(|d| d.attempts_left),
            passed: t.mcq_detail.as_ref().map(|d| d.passed),
            correct: t.mcq_detail.as_ref().map(|d| d.correct),
            total: t.mcq_detail.as_ref().map(|d| d.total),
        }),
    }
}

#[derive(Serialize)]
pub struct CatatanDto {
    pub lecture_id: u64,
    pub body: String,
    pub updated_at: Timestamp,
}

#[laravel::query]
pub struct KueriLearn {
    pub lecture: Option<u64>,
}

fn item_ringkas(l: &crate::modules::katalog::models::Lecture, sub_section_id: Option<u64>) -> ItemRingkasDto {
    ItemRingkasDto {
        id: l.id,
        title: l.title.clone(),
        lecture_type: l.lecture_type.clone(),
        order: l.order,
        duration_sec: l.duration_sec,
        sub_section_id,
        is_preview: l.is_preview,
    }
}

fn soal_kuis(q: &QuizQuestion) -> SoalDto {
    let jenis = JenisSoalKuis::dari(&q.question_type);
    SoalDto {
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

pub async fn learn(
    user: Authenticated<User>,
    penyimpan: Inject<dyn Penyimpan>,
    Params(course_id): Params<u64>,
    Query(query): Query<KueriLearn>,
) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    let p = pelaku(&me);
    let view = actions::tampilan_kursus(&p, course_id)
        .await
        .map_err(ke_galat_framework)?;

    let curriculum: Vec<BabDto> = view
        .daftar_bab
        .iter()
        .map(|bab| BabDto {
            id: bab.id,
            title: bab.title.clone(),
            order: bab.order,
            items: view
                .daftar_item
                .iter()
                .filter(|l| l.section_id == bab.id && l.sub_section_id.is_none())
                .map(|l| item_ringkas(l, None))
                .collect(),
            subsections: view
                .daftar_sub_bab
                .iter()
                .filter(|s| s.section_id == bab.id)
                .map(|s| SubBabDto {
                    id: s.id,
                    title: s.title.clone(),
                    order: s.order,
                    items: view
                        .daftar_item
                        .iter()
                        .filter(|l| l.sub_section_id == Some(s.id))
                        .map(|l| item_ringkas(l, Some(s.id)))
                        .collect(),
                })
                .collect(),
        })
        .collect();

    let (progres, positions, selesai) = match actions::ambil_progres(me.id, course_id).await {
        Ok(l) => (
            ProgresDto {
                percent: l.percent,
                done: l.done,
                total: l.total,
            },
            l.positions.clone(),
            l.lecture_ids.clone(),
        ),
        Err(_) => (
            ProgresDto {
                percent: 0,
                done: 0,
                total: view.daftar_item.len() as i64,
            },
            std::collections::HashMap::new(),
            Vec::new(),
        ),
    };

    let enrollment = actions::enrollment_saya(me.id, course_id).await.ok();
    let terdaftar = enrollment.is_some();
    let terakhir = enrollment
        .and_then(|e| e.last_lecture_id)
        .filter(|id| view.daftar_item.iter().any(|l| l.id == *id));
    let terpilih = query
        .lecture
        .filter(|id| view.daftar_item.iter().any(|l| l.id == *id))
        .or(terakhir)
        .or_else(|| view.daftar_item.first().map(|l| l.id));

    let mut detail: Option<ItemDetailDto> = None;
    let mut catatan_aktif: Option<String> = None;
    if let Some(lecture_id) = terpilih {
        if let Ok(v) = actions::tampilan_item(&p, course_id, lecture_id).await {
            let item = &v.item;
            let video_key = if item.video_key.is_empty() {
                None
            } else {
                Some(item.video_key.clone())
            };
            let video_url = match &video_key {
                Some(k) => tautan(&*penyimpan, k).await,
                None => None,
            };
            let material_url = if item.material_key.is_empty() {
                None
            } else {
                tautan(&*penyimpan, &item.material_key).await
            };
            detail = Some(ItemDetailDto {
                id: item.id,
                title: item.title.clone(),
                lecture_type: item.lecture_type.clone(),
                order: item.order,
                section_id: item.section_id,
                sub_section_id: item.sub_section_id,
                duration_sec: item.duration_sec,
                video_url,
                video_key,
                body: if item.lecture_type == "article" {
                    item.content_body.clone()
                } else {
                    None
                },
                material_url,
                material_name: item.material_name.clone(),
                material_downloadable: item.material_downloadable,
                quiz: v.quiz.as_ref().map(|t| KuisDto {
                    pass_score: t.quiz.pass_score,
                    max_attempts: t.quiz.max_attempts,
                    attempts_used: t.attempts_used,
                    attempts_left: t.attempts_left,
                    passed: t.passed,
                    best_score: t.best_score,
                    pending_review: t.pending_review,
                    essay_count: t.essay_count,
                    show_answers: t.quiz.show_answers,
                    questions: t.daftar_soal.iter().map(soal_kuis).collect(),
                    percobaan_terakhir: t.percobaan_terakhir.as_ref().map(|p| PercobaanKuisDto {
                        score: p.score,
                        passed: p.passed,
                        correct: p.correct,
                        total: p.total,
                        status: p.status.clone(),
                        review: p
                            .review
                            .iter()
                            .map(|r| ReviewKuisDto {
                                index: r.index,
                                correct: r.correct,
                                correct_index: r.correct_index,
                            })
                            .collect(),
                        answers: p.answers.clone(),
                    }),
                }),
            });
        }
        if let Ok(Some(note)) = actions::ambil_catatan_saya(me.id, course_id, lecture_id).await {
            catatan_aktif = Some(note.body);
        }
    }

    let tugas: Vec<TugasDto> = actions::daftar_tugas_siswa(&p, course_id)
        .await
        .unwrap_or_default()
        .iter()
        .map(tugas_dto)
        .collect();

    let catatan_daftar: Vec<CatatanDto> = actions::daftar_catatan_kursus(me.id, course_id)
        .await
        .unwrap_or_default()
        .iter()
        .map(|n| CatatanDto {
            lecture_id: n.lecture_id,
            body: n.body.clone(),
            updated_at: n.updated_at,
        })
        .collect();

    let course = KursusDto {
        id: view.course.id,
        title: view.course.title.clone(),
        slug: view.course.slug.clone(),
        summary: view.course.summary.clone(),
        mentor_name: view.mentor_name.clone(),
        thumbnail_url: tautan(&*penyimpan, &view.course.thumbnail_key).await,
    };

    Ok(inertia::render(
        "Belajar/Learn",
        props! {
            course,
            curriculum,
            progres,
            lecture => detail,
            tugas,
            catatan_aktif,
            catatan_daftar,
            positions,
            selesai,
            terdaftar,
        },
    ))
}

// ---------------------------------------------------------------------------
// Mutasi halaman: kuis, selesai, catatan, kumpul tugas
// ---------------------------------------------------------------------------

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

#[laravel::input]
#[validate(authenticated)]
pub struct PercobaanMasuk {
    #[validate(required, max_items(100))]
    pub answers: Vec<serde_json::Value>,
}

pub async fn quiz_attempt(
    user: Authenticated<User>,
    Params((course_id, lecture_id)): Params<(u64, u64)>,
    Valid(input): Valid<PercobaanMasuk>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    let jawaban: Vec<JawabanKuis> = match input.answers.iter().map(jawaban_dari).collect::<Result<Vec<_>, _>>() {
        Ok(j) => j,
        Err(g) => return Ok(gagal_kembali(g)),
    };
    match actions::kerjakan_kuis(&pelaku(&me), course_id, lecture_id, jawaban).await {
        Ok(h) => Ok(sukses_kembali(&format!(
            "Kuis selesai: nilai {} ({} dari {} benar).",
            h.score, h.correct, h.total
        ))),
        Err(g) => Ok(gagal_kembali(g)),
    }
}

pub async fn tandai_selesai(
    user: Authenticated<User>,
    Params((course_id, lecture_id)): Params<(u64, u64)>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    match actions::tandai_selesai(me.id, course_id, lecture_id).await {
        Ok(_) => Ok(sukses_kembali("Materi ditandai selesai.")),
        Err(g) => Ok(gagal_kembali(g)),
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct CatatanMasuk {
    #[serde(default)]
    #[validate(max_length(10000))]
    pub body: String,
}

pub async fn simpan_catatan(
    user: Authenticated<User>,
    Params((course_id, lecture_id)): Params<(u64, u64)>,
    Valid(input): Valid<CatatanMasuk>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    match actions::simpan_catatan(me.id, course_id, lecture_id, &input.body).await {
        Ok(_) => Ok(sukses_kembali("Catatan tersimpan.")),
        Err(g) => Ok(gagal_kembali(g)),
    }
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

pub async fn kumpul_tugas(
    user: Authenticated<User>,
    Params(assignment_id): Params<u64>,
    Valid(input): Valid<KumpulMasuk>,
) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    match actions::kumpul_tugas(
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
    {
        Ok(_) => Ok(sukses_kembali("Tugas terkumpul.")),
        Err(g) => Ok(gagal_kembali(g)),
    }
}

// ---------------------------------------------------------------------------
// Sertifikat saya + peserta mentor
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct KursusSelesaiDto {
    pub course_id: u64,
    pub title: String,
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

pub async fn sertifikat_saya(user: Authenticated<User>, penyimpan: Inject<dyn Penyimpan>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    let sertifikat = sertifikat_dtos(me.id, &*penyimpan).await?;
    let (rows, _total) = actions::daftar_enrollment_saya(me.id, 1, 50)
        .await
        .map_err(ke_galat_framework)?;
    let kursus_selesai: Vec<KursusSelesaiDto> = rows
        .iter()
        .filter(|r| r.enrollment.completed_at.is_some() || r.enrollment.progress_percent >= 100)
        .map(|r| KursusSelesaiDto {
            course_id: r.enrollment.course_id,
            title: r.course_title.clone(),
        })
        .collect();
    Ok(inertia::render(
        "Belajar/SertifikatSaya",
        props! { sertifikat, kursus_selesai },
    ))
}

#[laravel::input]
#[validate(authenticated)]
pub struct TerbitMasuk {
    #[validate(required)]
    pub course_id: u64,
}

pub async fn terbitkan(user: Authenticated<User>, Valid(input): Valid<TerbitMasuk>) -> laravel::Result<Redirect> {
    let Authenticated(me) = user;
    match actions::terbitkan_sertifikat(me.id, input.course_id).await {
        Ok(_) => Ok(Redirect::to("/sertifikat-saya").with("success", "Sertifikat sedang diproses.")),
        Err(g) => Ok(Redirect::to("/sertifikat-saya").with("error", g.pesan)),
    }
}

pub async fn peserta_mentor(user: Authenticated<User>) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    match actions::peserta_mentor(&pelaku(&me)).await {
        Ok(rows) => {
            let peserta: Vec<PesertaDto> = rows
                .iter()
                .map(|r| PesertaDto {
                    enrollment_id: r.enrollment_id,
                    course_id: r.course_id,
                    course_title: r.course_title.clone(),
                    user_id: r.user_id,
                    user_name: r.user_name.clone(),
                    percent: r.percent,
                    completed_at: r.completed_at,
                    enrolled_at: r.enrolled_at,
                })
                .collect();
            let total = peserta.len() as u64;
            Ok(inertia::render("Mentor/Peserta", props! { peserta, total }))
        }
        Err(g) => Ok(inertia::render(
            "Mentor/Peserta",
            props! { peserta => Vec::<PesertaDto>::new(), total => 0u64 },
        )
        .flash("error", g.pesan)),
    }
}

// ---------------------------------------------------------------------------
// Verifikasi sertifikat publik (port Verify.tsx lama; kode LMS-XXXX-XXXX)
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct VerifikasiHalamanDto {
    pub valid: bool,
    pub code: Option<String>,
    pub holder_name: Option<String>,
    pub holder_email: Option<String>,
    pub course_title: Option<String>,
    pub mentor_name: Option<String>,
    pub issued_at: Option<Timestamp>,
}

#[laravel::query]
pub struct KueriVerifikasi {
    pub code: Option<String>,
}

async fn halaman_verifikasi(code: Option<String>) -> laravel::Result<Page> {
    let kode = code.unwrap_or_default().trim().to_owned();
    if kode.is_empty() {
        return Ok(inertia::render(
            "Belajar/VerifikasiSertifikat",
            props! {
                kode,
                hasil => Option::<VerifikasiHalamanDto>::None,
                galat => Option::<String>::None,
            },
        ));
    }
    match actions::verifikasi_kode(&kode).await {
        Ok(v) => Ok(inertia::render(
            "Belajar/VerifikasiSertifikat",
            props! {
                kode,
                hasil => Some(VerifikasiHalamanDto {
                    valid: v.valid,
                    code: v.code,
                    holder_name: v.holder_name,
                    holder_email: v.holder_email,
                    course_title: v.course_title,
                    mentor_name: v.mentor_name,
                    issued_at: v.issued_at,
                }),
                galat => Option::<String>::None,
            },
        )),
        Err(g) => Ok(inertia::render(
            "Belajar/VerifikasiSertifikat",
            props! {
                kode,
                hasil => Option::<VerifikasiHalamanDto>::None,
                galat => Some(g.pesan),
            },
        )),
    }
}

/// GET /verifikasi-sertifikat?code= — publik, tanpa login.
pub async fn verifikasi_sertifikat(Query(query): Query<KueriVerifikasi>) -> laravel::Result<Page> {
    halaman_verifikasi(query.code).await
}

/// GET /verifikasi-sertifikat/{code} — publik, tanpa login.
pub async fn verifikasi_sertifikat_kode(Params(code): Params<String>) -> laravel::Result<Page> {
    halaman_verifikasi(Some(code)).await
}

/// Rute halaman web modul belajar (grup `web`): verifikasi sertifikat
/// publik, sisanya terautentikasi. Integrator mendaftarkan fungsi ini di
/// `src/routes/web.rs`.
pub fn routes_halaman(route: &mut Router) {
    route.get("/verifikasi-sertifikat", verifikasi_sertifikat);
    route.get("/verifikasi-sertifikat/{code}", verifikasi_sertifikat_kode);
    route.middleware(Authenticate).group(|route| {
        route.get("/belajar", belajar_saya);
        route.get("/belajar/{course}", learn);
        route.post("/belajar/{course}/lectures/{lecture}/quiz-attempt", quiz_attempt);
        route.post("/belajar/{course}/lectures/{lecture}/selesai", tandai_selesai);
        route.post("/belajar/{course}/lectures/{lecture}/catatan", simpan_catatan);
        route.post("/belajar/tugas/{assignment}/kumpul", kumpul_tugas);
        route.get("/sertifikat-saya", sertifikat_saya);
        route.post("/sertifikat-saya/terbit", terbitkan);
        route
            .get("/mentor/peserta", peserta_mentor)
            .middleware(require_role(PeranMinimum::Mentor));
        route.middleware(require_role(PeranMinimum::Admin)).group(|route| {
            route.get("/admin/sertifikat", super::certificates::tampil_admin_sertifikat);
        });
    });
}
