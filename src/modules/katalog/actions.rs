//! Kasus pakai modul katalog. Handler menerjemahkan HTTP menjadi panggilan ke sini;
//! aturan murni ada di `domain`, pemetaan database di `models`.

use std::collections::{HashMap, HashSet};

use laravel::db::Json;
use laravel::model::{create, update};
use laravel::pagination::Paginator;
use laravel::time::Timestamp;

use super::domain::{
    BahasaKursus, FaktaKelengkapan, FaktaKupon, FaktaKursus, FaktaLecture, HasilKupon, JenisDiskon, JenisLecture,
    Kelengkapan, SoalBaru, StatusArtikel, StatusKursus, TemplateSertifikat, TingkatKursus, TransisiKursus,
    boleh_hapus_sebagai_mentor, harga_valid, hitung_kelengkapan, normalisasi_kode, periksa_isi_lecture, periksa_kuis,
    periksa_pembuatan_kupon, periksa_poin, periksa_template, slug_unik, slugify, transisi_approve, transisi_arsip,
    transisi_batal_arsip, transisi_reject, transisi_submit, transisi_ubah, transisi_ubah_kurikulum, transisi_unpublish,
    urutan_baru, validasi_kupon,
};
use super::models::{
    Article, Category, Coupon, CouponCourse, Course, Lecture, Quiz, QuizQuestion, Section, SubSection,
};
use crate::events::KursusBerubah;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::pemeriksa_tugas_kursus::{PemeriksaTugasKursus, PetaKurikulum};

type Hasil<T> = Result<T, Galat>;

fn sistem(galat: laravel::Error) -> Galat {
    Galat::baru(JenisGalat::Sistem, galat.to_string())
}

/// Beri tahu pendengar perubahan kursus (sinkron pencarian) tanpa menunggu.
/// Kegagalan penjadwalan hanya dicatat; reindex berkala tetap berjalan.
fn kabari_kursus_berubah(course_id: u64) {
    let event = KursusBerubah { course_id };
    if let Err(galat) = event.dispatch_background() {
        tracing::warn!(%galat, course_id, "gagal menjadwalkan sinkron pencarian");
    }
}

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

fn tidak_berizin(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakBerizin, pesan)
}

fn tidak_ada(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakAda, pesan)
}

fn konflik(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::Konflik, pesan)
}

/// Pelaku operasi mentor/admin. `admin` dipasok handler dari peran pengguna
/// (sumber peran milik modul identitas; lihat CATATAN).
#[derive(Clone, Copy, Debug)]
pub struct Pelaku {
    pub user_id: u64,
    pub admin: bool,
}

fn status_kursus(course: &Course) -> StatusKursus {
    StatusKursus::dari_str(&course.status).unwrap_or(StatusKursus::Draft)
}

async fn ambil_kursus(id: u64) -> Hasil<Course> {
    Course::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Course tidak ditemukan"))
}

fn pastikan_milik(course: &Course, pelaku: &Pelaku, izinkan_admin: bool) -> Hasil<()> {
    if course.mentor_id == pelaku.user_id || (izinkan_admin && pelaku.admin) {
        Ok(())
    } else {
        Err(tidak_berizin("Bukan course milik Anda"))
    }
}

async fn ambil_milik(id: u64, pelaku: &Pelaku, izinkan_admin: bool) -> Hasil<Course> {
    let course = ambil_kursus(id).await?;
    pastikan_milik(&course, pelaku, izinkan_admin)?;
    Ok(course)
}

/// Terapkan transisi status hasil domain ke baris course dan simpan.
async fn simpan_transisi(course: &mut Course, transisi: &TransisiKursus) -> Hasil<Course> {
    let status = transisi.status.as_str().to_owned();
    let sebelum = if transisi.status == StatusKursus::Archived {
        transisi.status_sebelum_arsip.map(|s| s.as_str().to_owned())
    } else if transisi.status_sebelum_arsip.is_none() {
        None
    } else {
        course.status_before_archived.clone()
    };
    let catatan = if transisi.hapus_catatan_penolakan {
        None
    } else {
        course.rejection_note.clone()
    };
    update!(course {
        status: status.clone(),
        status_before_archived: sebelum.clone(),
        rejection_note: catatan.clone()
    })
    .await
    .map_err(sistem)?;
    course.status = status;
    course.status_before_archived = sebelum;
    course.rejection_note = catatan;
    kabari_kursus_berubah(course.id);
    Ok(course.clone())
}

// ---------------------------------------------------------------------------
// Kategori
// ---------------------------------------------------------------------------

pub async fn daftar_kategori() -> Hasil<Vec<Category>> {
    Category::query()
        .order_by(Category::name)
        .order_by(Category::id)
        .get()
        .await
        .map_err(sistem)
}

pub async fn kategori_berdasarkan_id(ids: &[u64]) -> Hasil<Vec<Category>> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    Category::query()
        .filter(Category::id.is_in(ids.to_vec()))
        .order_by(Category::name)
        .get()
        .await
        .map_err(sistem)
}

pub async fn buat_kategori(name: &str, description: Option<&str>) -> Hasil<Category> {
    let slug = slugify(name);
    if slug.is_empty() {
        return Err(tidak_valid("Nama kategori tidak valid"));
    }
    let sudah_ada = Category::query()
        .filter(Category::slug.eq(&slug))
        .exists()
        .await
        .map_err(sistem)?;
    if sudah_ada {
        return Err(konflik("Kategori dengan nama serupa sudah ada"));
    }
    let description = description.unwrap_or("").to_owned();
    create!(Category {
        name: name.trim(),
        slug,
        description,
    })
    .await
    .map_err(sistem)
}

pub async fn ubah_kategori(id: u64, name: Option<&str>, description: Option<&str>) -> Hasil<Category> {
    if name.is_none() && description.is_none() {
        return Err(tidak_valid("Minimal satu field diisi"));
    }
    let mut kategori = Category::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Kategori tidak ditemukan"))?;
    let mut name_baru = kategori.name.clone();
    let mut slug_baru = kategori.slug.clone();
    if let Some(name) = name
        && name != kategori.name
    {
        let slug = slugify(name);
        if slug.is_empty() {
            return Err(tidak_valid("Nama kategori tidak valid"));
        }
        let duplikat = Category::query()
            .filter(Category::slug.eq(&slug) & Category::id.ne(id))
            .exists()
            .await
            .map_err(sistem)?;
        if duplikat {
            return Err(konflik("Kategori dengan nama serupa sudah ada"));
        }
        name_baru = name.trim().to_owned();
        slug_baru = slug;
    }
    let deskripsi_baru = description
        .map(str::to_owned)
        .unwrap_or_else(|| kategori.description.clone());
    update!(kategori {
        name: name_baru.clone(),
        slug: slug_baru.clone(),
        description: deskripsi_baru.clone()
    })
    .await
    .map_err(sistem)?;
    kategori.name = name_baru;
    kategori.slug = slug_baru;
    kategori.description = deskripsi_baru;
    Ok(kategori)
}

pub async fn hapus_kategori(id: u64) -> Hasil<()> {
    let kategori = Category::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Kategori tidak ditemukan"))?;
    kategori.delete().await.map_err(sistem)?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Kursus publik
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Default)]
pub struct SaringanKursusPublik {
    pub q: Option<String>,
    pub category_id: Option<u64>,
    pub free_only: bool,
    pub featured: Option<bool>,
    pub difficulty: Option<String>,
    pub language: Option<String>,
    pub sort: Option<String>,
    pub limit: u64,
}

pub async fn daftar_kursus_publik(saringan: &SaringanKursusPublik) -> Hasil<Paginator<Course>> {
    let mut query = Course::query().filter(Course::status.eq("published"));
    if let Some(category_id) = saringan.category_id {
        query = query.filter(Course::category_id.eq(category_id));
    }
    if saringan.free_only {
        query = query.filter(Course::price.eq(0));
    }
    if let Some(featured) = saringan.featured {
        query = query.filter(Course::featured.eq(featured));
    }
    if let Some(difficulty) = &saringan.difficulty {
        query = query.filter(Course::difficulty.eq(difficulty));
    }
    if let Some(language) = &saringan.language {
        query = query.filter(Course::language.eq(language));
    }
    if let Some(q) = &saringan.q {
        query = query.filter(Course::title.contains(q) | Course::summary.contains(q));
    }
    let per_page = saringan.limit.clamp(1, 50);
    let query = if saringan.sort.as_deref() == Some("popular") {
        query
            .order_by(Course::students_count.desc())
            .order_by(Course::id.desc())
    } else {
        query.order_by(Course::created_at.desc()).order_by(Course::id.desc())
    };
    query.paginate(per_page).await.map_err(sistem)
}

pub async fn ambil_kursus_publik(slug: &str) -> Hasil<Option<Course>> {
    Course::query()
        .filter(Course::slug.eq(slug) & Course::status.eq("published"))
        .first()
        .await
        .map_err(sistem)
}

/// Kurikulum satu kursus: bab, sub-bab, lecture (terurut order, lalu id).
pub struct KurikulumKursus {
    pub sections: Vec<Section>,
    pub subsections: Vec<SubSection>,
    pub lectures: Vec<Lecture>,
}

pub async fn kurikulum_kursus(course_id: u64) -> Hasil<KurikulumKursus> {
    let sections = Section::query()
        .filter(Section::course_id.eq(course_id))
        .order_by(Section::order)
        .order_by(Section::id)
        .get()
        .await
        .map_err(sistem)?;
    let subsections = SubSection::query()
        .filter(SubSection::course_id.eq(course_id))
        .order_by(SubSection::order)
        .order_by(SubSection::id)
        .get()
        .await
        .map_err(sistem)?;
    let lectures = Lecture::query()
        .filter(Lecture::course_id.eq(course_id))
        .order_by(Lecture::order)
        .order_by(Lecture::id)
        .get()
        .await
        .map_err(sistem)?;
    Ok(KurikulumKursus {
        sections,
        subsections,
        lectures,
    })
}

/// Hasil pratinjau lecture publik. URL presign adalah tugas modul media;
/// di sini dikembalikan kunci penyimpanan apa adanya.
pub enum PratinjauLecture {
    Video {
        lecture_id: u64,
        judul: String,
        video_key: String,
    },
    Artikel {
        lecture_id: u64,
        judul: String,
        isi: String,
    },
    Berkas {
        lecture_id: u64,
        judul: String,
        material_key: String,
        material_name: String,
        boleh_unduh: bool,
    },
}

pub async fn pratinjau_lecture(slug: &str, lecture_id: u64) -> Hasil<PratinjauLecture> {
    let course = ambil_kursus_publik(slug)
        .await?
        .ok_or_else(|| tidak_ada("Course tidak ditemukan"))?;
    let lecture = Lecture::find(lecture_id)
        .await
        .map_err(sistem)?
        .filter(|l| l.course_id == course.id)
        .ok_or_else(|| tidak_ada("Lecture tidak ditemukan"))?;
    if !lecture.is_preview {
        return Err(tidak_ada("Lecture ini tidak menyediakan pratinjau"));
    }
    match JenisLecture::dari_str(&lecture.lecture_type) {
        Some(JenisLecture::Video) if !lecture.video_key.is_empty() => Ok(PratinjauLecture::Video {
            lecture_id: lecture.id,
            judul: lecture.title.clone(),
            video_key: lecture.video_key.clone(),
        }),
        Some(JenisLecture::Article) => Ok(PratinjauLecture::Artikel {
            lecture_id: lecture.id,
            judul: lecture.title.clone(),
            isi: lecture.content_body.clone().unwrap_or_default(),
        }),
        Some(JenisLecture::File) if !lecture.material_key.is_empty() => Ok(PratinjauLecture::Berkas {
            lecture_id: lecture.id,
            judul: lecture.title.clone(),
            material_key: lecture.material_key.clone(),
            material_name: lecture.material_name.clone().unwrap_or_else(|| "Materi".to_owned()),
            boleh_unduh: lecture.material_downloadable,
        }),
        _ => Err(tidak_ada("Lecture ini tidak menyediakan pratinjau")),
    }
}

// ---------------------------------------------------------------------------
// Kursus mentor
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct KursusBaru {
    pub title: String,
    pub category_id: u64,
    pub summary: String,
    pub description: String,
    pub price: i64,
    pub difficulty: TingkatKursus,
    pub language: BahasaKursus,
    pub learnings: Vec<String>,
    pub requirements: Vec<String>,
    pub thumbnail_key: String,
    pub promo_video_key: String,
}

#[derive(Clone, Debug, Default)]
pub struct TambalKursus {
    pub title: Option<String>,
    pub category_id: Option<u64>,
    pub summary: Option<String>,
    pub description: Option<String>,
    pub price: Option<i64>,
    pub difficulty: Option<TingkatKursus>,
    pub language: Option<BahasaKursus>,
    pub learnings: Option<Vec<String>>,
    pub requirements: Option<Vec<String>>,
    pub thumbnail_key: Option<String>,
    pub promo_video_key: Option<String>,
}

async fn slug_kursus_unik(basis: &str, kecuali_id: Option<u64>) -> Hasil<String> {
    let mut query = Course::query().filter(Course::slug.starts_with(basis));
    if let Some(id) = kecuali_id {
        query = query.filter(Course::id.ne(id));
    }
    let terpakai: HashSet<String> = query.pluck(Course::slug).await.map_err(sistem)?.into_iter().collect();
    Ok(slug_unik(basis, |calon| terpakai.contains(calon)))
}

fn periksa_poin_kursus(input: &KursusBaru) -> Hasil<()> {
    periksa_poin(&input.learnings, 12, 120, "yang dipelajari")?;
    periksa_poin(&input.requirements, 12, 160, "prasyarat")
}

pub async fn buat_kursus(pelaku: &Pelaku, input: KursusBaru) -> Hasil<Course> {
    harga_valid(input.price)?;
    periksa_poin_kursus(&input)?;
    let basis = slugify(&input.title);
    if basis.is_empty() {
        return Err(tidak_valid("Judul tidak valid"));
    }
    let kategori_ada = Category::find(input.category_id).await.map_err(sistem)?.is_some();
    if !kategori_ada {
        return Err(tidak_valid("Kategori tidak ditemukan"));
    }
    let slug = slug_kursus_unik(&basis, None).await?;
    let learnings = Json(input.learnings);
    let requirements = Json(input.requirements);
    let kursus = create!(Course {
        title: input.title,
        slug,
        summary: input.summary,
        description: input.description,
        price: input.price,
        difficulty: input.difficulty.as_str(),
        language: input.language.as_str(),
        learnings,
        requirements,
        thumbnail_key: input.thumbnail_key,
        promo_video_key: input.promo_video_key,
        mentor_id: pelaku.user_id,
        category_id: input.category_id,
    })
    .await
    .map_err(sistem)?;
    kabari_kursus_berubah(kursus.id);
    Ok(kursus)
}

pub async fn daftar_kursus_milik(
    pelaku: &Pelaku,
    status: Option<StatusKursus>,
    limit: u64,
) -> Hasil<Paginator<Course>> {
    let mut query = Course::query().filter(Course::mentor_id.eq(pelaku.user_id));
    if let Some(status) = status {
        query = query.filter(Course::status.eq(status.as_str()));
    }
    query
        .order_by(Course::updated_at.desc())
        .order_by(Course::id.desc())
        .paginate(limit.clamp(1, 50))
        .await
        .map_err(sistem)
}

pub async fn ambil_kursus_milik(id: u64, pelaku: &Pelaku, izinkan_admin: bool) -> Hasil<Course> {
    ambil_milik(id, pelaku, izinkan_admin).await
}

pub async fn ubah_kursus(pelaku: &Pelaku, id: u64, tambal: TambalKursus) -> Hasil<Course> {
    let mut course = ambil_milik(id, pelaku, pelaku.admin).await?;
    let pemilik = course.mentor_id == pelaku.user_id;
    let transisi = transisi_ubah(status_kursus(&course), pelaku.admin, pemilik)?;
    if let Some(price) = tambal.price {
        harga_valid(price)?;
    }
    if let Some(learnings) = &tambal.learnings {
        periksa_poin(learnings, 12, 120, "yang dipelajari")?;
    }
    if let Some(requirements) = &tambal.requirements {
        periksa_poin(requirements, 12, 160, "prasyarat")?;
    }
    let mut category_id_baru = course.category_id;
    if let Some(category_id) = tambal.category_id {
        let ada = Category::find(category_id).await.map_err(sistem)?.is_some();
        if !ada {
            return Err(tidak_valid("Kategori tidak ditemukan"));
        }
        category_id_baru = Some(category_id);
    }
    let mut title_baru = course.title.clone();
    let mut slug_baru = course.slug.clone();
    if let Some(title) = &tambal.title
        && *title != course.title
    {
        let basis = slugify(title);
        if basis.is_empty() {
            return Err(tidak_valid("Judul tidak valid"));
        }
        slug_baru = slug_kursus_unik(&basis, Some(id)).await?;
        title_baru = title.clone();
    }
    let summary_baru = tambal.summary.unwrap_or_else(|| course.summary.clone());
    let description_baru = tambal.description.unwrap_or_else(|| course.description.clone());
    let price_baru = tambal.price.unwrap_or(course.price);
    let difficulty_baru = tambal
        .difficulty
        .map(|d| d.as_str().to_owned())
        .unwrap_or_else(|| course.difficulty.clone());
    let language_baru = tambal
        .language
        .map(|l| l.as_str().to_owned())
        .unwrap_or_else(|| course.language.clone());
    let thumbnail_key_baru = tambal
        .thumbnail_key
        .clone()
        .unwrap_or_else(|| course.thumbnail_key.clone());
    let promo_video_key_baru = tambal
        .promo_video_key
        .clone()
        .unwrap_or_else(|| course.promo_video_key.clone());
    let learnings_baru = tambal
        .learnings
        .clone()
        .map(Json)
        .unwrap_or_else(|| course.learnings.clone());
    let requirements_baru = tambal
        .requirements
        .clone()
        .map(Json)
        .unwrap_or_else(|| course.requirements.clone());
    let status_baru = transisi.status.as_str().to_owned();
    let rejection_note_baru = if transisi.hapus_catatan_penolakan {
        None
    } else {
        course.rejection_note.clone()
    };
    update!(course {
        title: title_baru.clone(),
        slug: slug_baru.clone(),
        summary: summary_baru.clone(),
        description: description_baru.clone(),
        category_id: category_id_baru,
        price: price_baru,
        difficulty: difficulty_baru.clone(),
        language: language_baru.clone(),
        thumbnail_key: thumbnail_key_baru.clone(),
        promo_video_key: promo_video_key_baru.clone(),
        learnings: learnings_baru.clone(),
        requirements: requirements_baru.clone(),
        status: status_baru.clone(),
        rejection_note: rejection_note_baru.clone(),
    })
    .await
    .map_err(sistem)?;
    course.title = title_baru;
    course.slug = slug_baru;
    course.summary = summary_baru;
    course.description = description_baru;
    course.category_id = category_id_baru;
    course.price = price_baru;
    course.difficulty = difficulty_baru;
    course.language = language_baru;
    course.thumbnail_key = thumbnail_key_baru;
    course.promo_video_key = promo_video_key_baru;
    course.learnings = learnings_baru;
    course.requirements = requirements_baru;
    course.status = status_baru;
    course.rejection_note = rejection_note_baru;
    kabari_kursus_berubah(course.id);
    Ok(course)
}

pub async fn hapus_kursus(pelaku: &Pelaku, id: u64) -> Hasil<()> {
    let course = ambil_milik(id, pelaku, false).await?;
    boleh_hapus_sebagai_mentor(status_kursus(&course), course.students_count)?;
    course.delete().await.map_err(sistem)?;
    kabari_kursus_berubah(id);
    Ok(())
}

pub async fn duplikat_kursus(pelaku: &Pelaku, id: u64) -> Hasil<Course> {
    let sumber = ambil_milik(id, pelaku, pelaku.admin).await?;
    let judul = format!("{} (Salinan)", sumber.title);
    let basis = slugify(&judul);
    let slug = slug_kursus_unik(&basis, None).await?;
    let learnings = sumber.learnings.clone();
    let requirements = sumber.requirements.clone();
    let salinan = create!(Course {
        title: judul,
        slug,
        summary: sumber.summary.clone(),
        description: sumber.description.clone(),
        price: sumber.price,
        difficulty: sumber.difficulty.clone(),
        language: sumber.language.clone(),
        currency: sumber.currency.clone(),
        thumbnail_key: sumber.thumbnail_key.clone(),
        promo_video_key: sumber.promo_video_key.clone(),
        learnings,
        requirements,
        mentor_id: sumber.mentor_id,
        category_id: sumber.category_id,
    })
    .await
    .map_err(sistem)?;
    let baru_id = salinan.id;

    let kurikulum = kurikulum_kursus(id).await?;
    let mut peta_section: HashMap<u64, u64> = HashMap::new();
    for section in &kurikulum.sections {
        let copy = create!(Section {
            title: section.title.clone(),
            order: section.order,
            course_id: baru_id,
        })
        .await
        .map_err(sistem)?;
        peta_section.insert(section.id, copy.id);
    }
    let mut peta_sub: HashMap<u64, u64> = HashMap::new();
    for sub in &kurikulum.subsections {
        let Some(section_baru) = peta_section.get(&sub.section_id) else {
            continue;
        };
        let copy = create!(SubSection {
            title: sub.title.clone(),
            order: sub.order,
            course_id: baru_id,
            section_id: *section_baru,
        })
        .await
        .map_err(sistem)?;
        peta_sub.insert(sub.id, copy.id);
    }
    for lecture in &kurikulum.lectures {
        let Some(section_baru) = peta_section.get(&lecture.section_id) else {
            continue;
        };
        let sub_baru = lecture.sub_section_id.and_then(|s| peta_sub.get(&s).copied());
        let copy = create!(Lecture {
            title: lecture.title.clone(),
            lecture_type: lecture.lecture_type.clone(),
            content_body: lecture.content_body.clone(),
            video_key: lecture.video_key.clone(),
            material_key: lecture.material_key.clone(),
            material_name: lecture.material_name.clone(),
            duration_sec: lecture.duration_sec,
            is_preview: lecture.is_preview,
            order: lecture.order,
            course_id: baru_id,
            section_id: *section_baru,
            sub_section_id: sub_baru,
        })
        .await
        .map_err(sistem)?;
        salin_kuis_lecture(lecture.id, copy.id).await?;
    }
    let mut section: Vec<(u64, u64)> = peta_section.into_iter().collect();
    section.sort_unstable();
    let mut sub_section: Vec<(u64, u64)> = peta_sub.into_iter().collect();
    sub_section.sort_unstable();
    let peta = PetaKurikulum { section, sub_section };
    laravel::resolve::<dyn PemeriksaTugasKursus>()
        .await
        .map_err(sistem)?
        .salin_tugas(id, baru_id, &peta)
        .await?;
    kabari_kursus_berubah(salinan.id);
    Ok(salinan)
}

async fn salin_kuis_lecture(lecture_asal: u64, lecture_baru: u64) -> Hasil<()> {
    let Some(kuis_asal) = Quiz::query()
        .filter(Quiz::lecture_id.eq(lecture_asal))
        .first()
        .await
        .map_err(sistem)?
    else {
        return Ok(());
    };
    let kuis_baru = create!(Quiz {
        pass_score: kuis_asal.pass_score,
        max_attempts: kuis_asal.max_attempts,
        show_answers: kuis_asal.show_answers,
        lecture_id: lecture_baru,
    })
    .await
    .map_err(sistem)?;
    let soal = QuizQuestion::query()
        .filter(QuizQuestion::quiz_id.eq(kuis_asal.id))
        .order_by(QuizQuestion::order)
        .order_by(QuizQuestion::id)
        .get()
        .await
        .map_err(sistem)?;
    for s in soal {
        let options = s.options.clone();
        create!(QuizQuestion {
            prompt: s.prompt,
            question_type: s.question_type,
            options,
            answer_index: s.answer_index,
            order: s.order,
            quiz_id: kuis_baru.id,
        })
        .await
        .map_err(sistem)?;
    }
    Ok(())
}

pub async fn pasang_template_sertifikat(pelaku: &Pelaku, id: u64, template: &TemplateSertifikat) -> Hasil<Course> {
    periksa_template(template)?;
    let mut course = ambil_milik(id, pelaku, pelaku.admin).await?;
    let image_key = Some(template.image_key.clone());
    let (nx, ny, kx, ky) = (
        Some(template.nama_x),
        Some(template.nama_y),
        Some(template.kode_x),
        Some(template.kode_y),
    );
    let (nf, kf) = (template.nama_font_size, template.kode_font_size);
    update!(course {
        cert_image_key: image_key.clone(),
        cert_name_x: nx,
        cert_name_y: ny,
        cert_code_x: kx,
        cert_code_y: ky,
        cert_name_font_size: nf,
        cert_code_font_size: kf,
    })
    .await
    .map_err(sistem)?;
    course.cert_image_key = image_key;
    course.cert_name_x = nx;
    course.cert_name_y = ny;
    course.cert_code_x = kx;
    course.cert_code_y = ky;
    course.cert_name_font_size = nf;
    course.cert_code_font_size = kf;
    Ok(course)
}

pub async fn hapus_template_sertifikat(pelaku: &Pelaku, id: u64) -> Hasil<Course> {
    let mut course = ambil_milik(id, pelaku, pelaku.admin).await?;
    update!(course {
        cert_image_key: None::<String>,
        cert_name_x: None::<f64>,
        cert_name_y: None::<f64>,
        cert_code_x: None::<f64>,
        cert_code_y: None::<f64>,
        cert_name_font_size: None::<f64>,
        cert_code_font_size: None::<f64>,
    })
    .await
    .map_err(sistem)?;
    course.cert_image_key = None;
    course.cert_name_x = None;
    course.cert_name_y = None;
    course.cert_code_x = None;
    course.cert_code_y = None;
    course.cert_name_font_size = None;
    course.cert_code_font_size = None;
    Ok(course)
}

/// Template sertifikat tersimpan, bila ada.
pub fn template_tersimpan(course: &Course) -> Option<TemplateSertifikat> {
    Some(TemplateSertifikat {
        image_key: course.cert_image_key.clone()?,
        nama_x: course.cert_name_x?,
        nama_y: course.cert_name_y?,
        kode_x: course.cert_code_x?,
        kode_y: course.cert_code_y?,
        nama_font_size: course.cert_name_font_size,
        kode_font_size: course.cert_code_font_size,
    })
}

pub async fn kelengkapan_kursus(id: u64, pelaku: &Pelaku) -> Hasil<Kelengkapan> {
    let course = ambil_milik(id, pelaku, pelaku.admin).await?;
    let jumlah_section = Section::query()
        .filter(Section::course_id.eq(id))
        .count()
        .await
        .map_err(sistem)?;
    let lectures = Lecture::query()
        .filter(Lecture::course_id.eq(id))
        .get()
        .await
        .map_err(sistem)?;
    let lecture_ids: Vec<u64> = lectures.iter().map(|l| l.id).collect();
    let jumlah_soal = jumlah_soal_per_lecture(&lecture_ids).await?;
    let fakta_lectures = lectures
        .iter()
        .map(|l| FaktaLecture {
            jenis: JenisLecture::dari_str(&l.lecture_type).unwrap_or_default(),
            video_terisi: !l.video_key.is_empty(),
            isi_artikel_len: l.content_body.as_deref().unwrap_or("").len(),
            material_terisi: !l.material_key.is_empty(),
            soal_terisi: jumlah_soal.get(&l.id).copied().unwrap_or(0) > 0,
        })
        .collect();
    let fakta = FaktaKursus {
        judul: course.title.clone(),
        ringkasan: course.summary.clone(),
        deskripsi: course.description.clone(),
        ada_kategori: course.category_id.is_some(),
        tingkat_terisi: TingkatKursus::dari_str(&course.difficulty).is_some(),
        bahasa_terisi: BahasaKursus::dari_str(&course.language).is_some(),
        thumbnail_terisi: !course.thumbnail_key.is_empty(),
    };
    // Tugas MCQ milik modul belajar dipasok lewat kontrak kernel.
    let tugas = laravel::resolve::<dyn PemeriksaTugasKursus>()
        .await
        .map_err(sistem)?
        .hitung_tugas(id)
        .await?;
    let kurikulum = FaktaKelengkapan {
        jumlah_section,
        lectures: fakta_lectures,
        tugas,
    };
    Ok(hitung_kelengkapan(&fakta, &kurikulum))
}

async fn jumlah_soal_per_lecture(lecture_ids: &[u64]) -> Hasil<HashMap<u64, u64>> {
    if lecture_ids.is_empty() {
        return Ok(HashMap::new());
    }
    let quizzes = Quiz::query()
        .filter(Quiz::lecture_id.is_in(lecture_ids.to_vec()))
        .get()
        .await
        .map_err(sistem)?;
    let quiz_ids: Vec<u64> = quizzes.iter().map(|q| q.id).collect();
    let questions = if quiz_ids.is_empty() {
        Vec::new()
    } else {
        QuizQuestion::query()
            .filter(QuizQuestion::quiz_id.is_in(quiz_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let mut per_quiz: HashMap<u64, u64> = HashMap::new();
    for q in &questions {
        *per_quiz.entry(q.quiz_id).or_default() += 1;
    }
    let mut hasil = HashMap::new();
    for quiz in &quizzes {
        hasil.insert(quiz.lecture_id, per_quiz.get(&quiz.id).copied().unwrap_or(0));
    }
    Ok(hasil)
}

pub async fn ambil_pesan(pelaku: &Pelaku, id: u64) -> Hasil<(String, String)> {
    let course = ambil_milik(id, pelaku, pelaku.admin).await?;
    Ok((course.welcome_message, course.congrats_message))
}

pub async fn simpan_pesan(pelaku: &Pelaku, id: u64, welcome: &str, congrats: &str) -> Hasil<Course> {
    let mut course = ambil_milik(id, pelaku, pelaku.admin).await?;
    let welcome_message = welcome.to_owned();
    let congrats_message = congrats.to_owned();
    update!(course {
        welcome_message: welcome_message.clone(),
        congrats_message: congrats_message.clone()
    })
    .await
    .map_err(sistem)?;
    course.welcome_message = welcome_message;
    course.congrats_message = congrats_message;
    Ok(course)
}

// ---------------------------------------------------------------------------
// Transisi status mentor
// ---------------------------------------------------------------------------

pub async fn ajukan_review(pelaku: &Pelaku, id: u64) -> Hasil<Course> {
    let mut course = ambil_milik(id, pelaku, pelaku.admin).await?;
    let transisi = transisi_submit(status_kursus(&course))?;
    let kelengkapan = kelengkapan_kursus(id, pelaku).await?;
    if !kelengkapan.siap {
        let kurang: Vec<String> = kelengkapan
            .items
            .iter()
            .filter(|i| !i.selesai)
            .map(|i| format!("- {}", i.label))
            .collect();
        return Err(tidak_valid(format!(
            "Lengkapi dulu item berikut sebelum mengajukan review:\n{}",
            kurang.join("\n")
        )));
    }
    simpan_transisi(&mut course, &transisi).await
}

pub async fn tarik_terbit(pelaku: &Pelaku, id: u64) -> Hasil<Course> {
    let mut course = ambil_milik(id, pelaku, false).await?;
    let transisi = transisi_unpublish(status_kursus(&course))?;
    simpan_transisi(&mut course, &transisi).await
}

pub async fn arsipkan(pelaku: &Pelaku, id: u64) -> Hasil<Course> {
    let mut course = ambil_milik(id, pelaku, false).await?;
    let transisi = transisi_arsip(status_kursus(&course))?;
    simpan_transisi(&mut course, &transisi).await
}

pub async fn batal_arsip(pelaku: &Pelaku, id: u64) -> Hasil<Course> {
    let mut course = ambil_milik(id, pelaku, false).await?;
    let sebelum = course
        .status_before_archived
        .as_deref()
        .and_then(StatusKursus::dari_str);
    let transisi = transisi_batal_arsip(status_kursus(&course), sebelum, course.students_count)?;
    simpan_transisi(&mut course, &transisi).await
}

// ---------------------------------------------------------------------------
// Admin kursus
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Default)]
pub struct SaringanKursusAdmin {
    pub status: Option<StatusKursus>,
    pub q: Option<String>,
    pub mentor_id: Option<u64>,
    pub limit: u64,
}

pub async fn daftar_kursus_admin(saringan: &SaringanKursusAdmin) -> Hasil<Paginator<Course>> {
    let mut query = Course::query().filter(Course::id.gt(0));
    match saringan.status {
        Some(status) => query = query.filter(Course::status.eq(status.as_str())),
        None => query = query.filter(Course::status.ne("archived")),
    }
    if let Some(mentor_id) = saringan.mentor_id {
        query = query.filter(Course::mentor_id.eq(mentor_id));
    }
    if let Some(q) = &saringan.q {
        query = query.filter(Course::title.contains(q) | Course::summary.contains(q));
    }
    query
        .order_by(Course::updated_at.desc())
        .order_by(Course::id.desc())
        .paginate(saringan.limit.clamp(1, 50))
        .await
        .map_err(sistem)
}

pub async fn setujui_kursus(id: u64) -> Hasil<Course> {
    let mut course = ambil_kursus(id).await?;
    let transisi = transisi_approve(status_kursus(&course))?;
    simpan_transisi(&mut course, &transisi).await
}

pub async fn tolak_kursus(id: u64, catatan: &str) -> Hasil<Course> {
    let mut course = ambil_kursus(id).await?;
    let _ = transisi_reject(status_kursus(&course))?;
    let status = StatusKursus::Rejected.as_str().to_owned();
    let rejection_note = Some(catatan.to_owned());
    update!(course {
        status: status.clone(),
        rejection_note: rejection_note.clone()
    })
    .await
    .map_err(sistem)?;
    course.status = status;
    course.rejection_note = rejection_note;
    kabari_kursus_berubah(course.id);
    Ok(course)
}

pub async fn tandai_unggulan(id: u64, featured: bool) -> Hasil<Course> {
    let mut course = ambil_kursus(id).await?;
    update!(course { featured }).await.map_err(sistem)?;
    course.featured = featured;
    kabari_kursus_berubah(course.id);
    Ok(course)
}

/// Bagian counter kursus yang ditulis satu pemanggil. Tiap varian hanya
/// menyentuh kolomnya sendiri, jadi penulis jumlah siswa dan penulis rating
/// tidak saling menimpa.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum PerubahanCounter {
    JumlahSiswa(i64),
    Rating { rata: f64, jumlah: i64 },
}

/// Tulis cache counter kursus. Pemanggil lintas modul (belajar untuk jumlah
/// siswa, sosial untuk rating) lewat kontrak kernel; fungsi ini titik
/// integrasinya. Nilai di-clamp seperti sebelumnya.
pub async fn hitung_ulang_counter(id: u64, perubahan: PerubahanCounter) -> Hasil<Course> {
    let mut course = ambil_kursus(id).await?;
    match perubahan {
        PerubahanCounter::JumlahSiswa(jumlah) => {
            let students_count = jumlah.max(0);
            update!(course { students_count }).await.map_err(sistem)?;
            course.students_count = students_count;
        }
        PerubahanCounter::Rating { rata, jumlah } => {
            let rating_avg = rata.clamp(0.0, 5.0);
            let rating_count = jumlah.max(0);
            update!(course {
                rating_avg,
                rating_count
            })
            .await
            .map_err(sistem)?;
            course.rating_avg = rating_avg;
            course.rating_count = rating_count;
        }
    }
    kabari_kursus_berubah(course.id);
    Ok(course)
}

// ---------------------------------------------------------------------------
// Kurikulum: section, subsection, lecture, kuis
// ---------------------------------------------------------------------------

/// Pastikan kurikulum boleh diubah pelaku; terapkan transisi revisi bila
/// kursus published milik pelaku (meniru alur lama).
async fn pastikan_kurikulum_bisa_diubah(course: &mut Course, pelaku: &Pelaku) -> Hasil<()> {
    pastikan_milik(course, pelaku, pelaku.admin)?;
    let pemilik = course.mentor_id == pelaku.user_id;
    let transisi = transisi_ubah_kurikulum(status_kursus(course), pelaku.admin, pemilik);
    if transisi.status != status_kursus(course) || transisi.hapus_catatan_penolakan {
        simpan_transisi(course, &transisi).await?;
    }
    Ok(())
}

async fn ambil_section_dan_pastikan(section_id: u64, pelaku: &Pelaku) -> Hasil<Section> {
    let section = Section::find(section_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Section tidak ditemukan"))?;
    let mut course = ambil_kursus(section.course_id).await?;
    pastikan_kurikulum_bisa_diubah(&mut course, pelaku).await?;
    Ok(section)
}

pub async fn buat_section(pelaku: &Pelaku, course_id: u64, title: &str, order: Option<i64>) -> Hasil<Section> {
    let mut course = ambil_kursus(course_id).await?;
    pastikan_kurikulum_bisa_diubah(&mut course, pelaku).await?;
    let jumlah = Section::query()
        .filter(Section::course_id.eq(course_id))
        .count()
        .await
        .map_err(sistem)? as i64;
    create!(Section {
        title: title.trim(),
        order: urutan_baru(jumlah, order),
        course_id,
    })
    .await
    .map_err(sistem)
}

pub async fn ubah_section(pelaku: &Pelaku, section_id: u64, title: Option<&str>, order: Option<i64>) -> Hasil<Section> {
    if title.is_none() && order.is_none() {
        return Err(tidak_valid("Minimal satu field diisi"));
    }
    let mut section = ambil_section_dan_pastikan(section_id, pelaku).await?;
    let title_baru = title
        .map(|t| t.trim().to_owned())
        .unwrap_or_else(|| section.title.clone());
    let order_baru = order.unwrap_or(section.order);
    update!(section {
        title: title_baru.clone(),
        order: order_baru
    })
    .await
    .map_err(sistem)?;
    section.title = title_baru;
    section.order = order_baru;
    Ok(section)
}

pub async fn hapus_section(pelaku: &Pelaku, section_id: u64) -> Hasil<()> {
    let section = ambil_section_dan_pastikan(section_id, pelaku).await?;
    section.delete().await.map_err(sistem)
}

pub async fn buat_subsection(pelaku: &Pelaku, section_id: u64, title: &str, order: Option<i64>) -> Hasil<SubSection> {
    let section = ambil_section_dan_pastikan(section_id, pelaku).await?;
    let jumlah = SubSection::query()
        .filter(SubSection::section_id.eq(section_id))
        .count()
        .await
        .map_err(sistem)? as i64;
    create!(SubSection {
        title: title.trim(),
        order: urutan_baru(jumlah, order),
        course_id: section.course_id,
        section_id,
    })
    .await
    .map_err(sistem)
}

async fn ambil_subsection_dan_pastikan(subsection_id: u64, pelaku: &Pelaku) -> Hasil<SubSection> {
    let sub = SubSection::find(subsection_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Sub-bab tidak ditemukan"))?;
    let mut course = ambil_kursus(sub.course_id).await?;
    pastikan_kurikulum_bisa_diubah(&mut course, pelaku).await?;
    Ok(sub)
}

pub async fn ubah_subsection(
    pelaku: &Pelaku,
    subsection_id: u64,
    title: Option<&str>,
    order: Option<i64>,
) -> Hasil<SubSection> {
    if title.is_none() && order.is_none() {
        return Err(tidak_valid("Minimal satu field diisi"));
    }
    let mut sub = ambil_subsection_dan_pastikan(subsection_id, pelaku).await?;
    let title_baru = title.map(|t| t.trim().to_owned()).unwrap_or_else(|| sub.title.clone());
    let order_baru = order.unwrap_or(sub.order);
    update!(sub {
        title: title_baru.clone(),
        order: order_baru
    })
    .await
    .map_err(sistem)?;
    sub.title = title_baru;
    sub.order = order_baru;
    Ok(sub)
}

pub async fn hapus_subsection(pelaku: &Pelaku, subsection_id: u64) -> Hasil<()> {
    let sub = ambil_subsection_dan_pastikan(subsection_id, pelaku).await?;
    // Lecture tetap aman: turun ke posisi langsung di bab.
    Lecture::query()
        .filter(Lecture::sub_section_id.eq(subsection_id))
        .update_values(laravel::db::values! { "sub_section_id": None::<u64> })
        .await
        .map_err(sistem)?;
    sub.delete().await.map_err(sistem)
}

#[derive(Clone, Debug)]
pub struct LectureBaru {
    pub title: String,
    pub jenis: JenisLecture,
    pub sub_section_id: Option<u64>,
    pub content_body: Option<String>,
    pub video_key: String,
    pub material_key: String,
    pub material_name: Option<String>,
    pub material_downloadable: bool,
    pub duration_sec: i64,
    pub is_preview: bool,
    pub order: Option<i64>,
}

#[derive(Clone, Debug, Default)]
pub struct LectureTambal {
    pub title: Option<String>,
    pub sub_section_id: Option<Option<u64>>,
    pub content_body: Option<String>,
    pub video_key: Option<String>,
    pub material_key: Option<String>,
    pub material_name: Option<String>,
    pub material_downloadable: Option<bool>,
    pub duration_sec: Option<i64>,
    pub is_preview: Option<bool>,
    pub order: Option<i64>,
}

pub async fn buat_lecture(pelaku: &Pelaku, section_id: u64, input: LectureBaru) -> Hasil<Lecture> {
    periksa_isi_lecture(
        input.jenis,
        input.content_body.as_deref(),
        &input.video_key,
        &input.material_key,
    )?;
    let section = ambil_section_dan_pastikan(section_id, pelaku).await?;
    if let Some(sub_id) = input.sub_section_id {
        let sub_ada = SubSection::query()
            .filter(SubSection::id.eq(sub_id) & SubSection::section_id.eq(section_id))
            .exists()
            .await
            .map_err(sistem)?;
        if !sub_ada {
            return Err(tidak_valid("Sub-bab tidak ditemukan di bab ini"));
        }
    }
    let mut hitung = Lecture::query().filter(Lecture::section_id.eq(section_id));
    hitung = match input.sub_section_id {
        Some(sub_id) => hitung.filter(Lecture::sub_section_id.eq(sub_id)),
        None => hitung.filter(Lecture::sub_section_id.is_null()),
    };
    let jumlah = hitung.count().await.map_err(sistem)? as i64;
    let lecture = create!(Lecture {
        title: input.title.trim(),
        lecture_type: input.jenis.as_str(),
        content_body: input.content_body,
        video_key: input.video_key,
        material_key: input.material_key,
        material_name: input.material_name,
        material_downloadable: input.material_downloadable,
        duration_sec: input.duration_sec,
        is_preview: input.is_preview,
        order: urutan_baru(jumlah, input.order),
        course_id: section.course_id,
        section_id,
        sub_section_id: input.sub_section_id,
    })
    .await
    .map_err(sistem)?;
    if input.jenis == JenisLecture::Quiz {
        buat_kuis_bawaan(lecture.id).await?;
    }
    Ok(lecture)
}

async fn buat_kuis_bawaan(lecture_id: u64) -> Hasil<Quiz> {
    let quiz = create!(Quiz {
        pass_score: 70,
        max_attempts: 3,
        show_answers: true,
        lecture_id,
    })
    .await
    .map_err(sistem)?;
    let options = Json(vec!["Pilihan A".to_owned(), "Pilihan B".to_owned()]);
    create!(QuizQuestion {
        prompt: "Tuliskan pertanyaan evaluasi untuk mengukur pemahaman peserta pada bab ini.",
        question_type: "mcq",
        options,
        answer_index: 0,
        order: 0,
        quiz_id: quiz.id,
    })
    .await
    .map_err(sistem)?;
    Ok(quiz)
}

async fn ambil_lecture_dan_pastikan(lecture_id: u64, pelaku: &Pelaku) -> Hasil<Lecture> {
    let lecture = Lecture::find(lecture_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Lecture tidak ditemukan"))?;
    let mut course = ambil_kursus(lecture.course_id).await?;
    pastikan_kurikulum_bisa_diubah(&mut course, pelaku).await?;
    Ok(lecture)
}

pub async fn ubah_lecture(pelaku: &Pelaku, lecture_id: u64, tambal: LectureTambal) -> Hasil<Lecture> {
    let mut lecture = ambil_lecture_dan_pastikan(lecture_id, pelaku).await?;
    let mut sub_baru = lecture.sub_section_id;
    if let Some(sub) = tambal.sub_section_id {
        match sub {
            None => sub_baru = None,
            Some(sub_id) => {
                let sub_ada = SubSection::query()
                    .filter(SubSection::id.eq(sub_id) & SubSection::section_id.eq(lecture.section_id))
                    .exists()
                    .await
                    .map_err(sistem)?;
                if !sub_ada {
                    return Err(tidak_valid("Sub-bab tidak ditemukan di bab ini"));
                }
                sub_baru = Some(sub_id);
            }
        }
    }
    let title_baru = tambal
        .title
        .map(|t| t.trim().to_owned())
        .unwrap_or_else(|| lecture.title.clone());
    let content_body_baru = tambal
        .content_body
        .map(Some)
        .unwrap_or_else(|| lecture.content_body.clone());
    let video_key_baru = tambal.video_key.unwrap_or_else(|| lecture.video_key.clone());
    let material_key_baru = tambal.material_key.unwrap_or_else(|| lecture.material_key.clone());
    let material_name_baru = tambal
        .material_name
        .map(Some)
        .unwrap_or_else(|| lecture.material_name.clone());
    let downloadable_baru = tambal.material_downloadable.unwrap_or(lecture.material_downloadable);
    let duration_sec_baru = tambal.duration_sec.unwrap_or(lecture.duration_sec);
    let is_preview_baru = tambal.is_preview.unwrap_or(lecture.is_preview);
    let order_baru = tambal.order.unwrap_or(lecture.order);
    update!(lecture {
        title: title_baru.clone(),
        sub_section_id: sub_baru,
        content_body: content_body_baru.clone(),
        video_key: video_key_baru.clone(),
        material_key: material_key_baru.clone(),
        material_name: material_name_baru.clone(),
        material_downloadable: downloadable_baru,
        duration_sec: duration_sec_baru,
        is_preview: is_preview_baru,
        order: order_baru,
    })
    .await
    .map_err(sistem)?;
    lecture.title = title_baru;
    lecture.sub_section_id = sub_baru;
    lecture.content_body = content_body_baru;
    lecture.video_key = video_key_baru;
    lecture.material_key = material_key_baru;
    lecture.material_name = material_name_baru;
    lecture.material_downloadable = downloadable_baru;
    lecture.duration_sec = duration_sec_baru;
    lecture.is_preview = is_preview_baru;
    lecture.order = order_baru;
    Ok(lecture)
}

pub async fn hapus_lecture(pelaku: &Pelaku, lecture_id: u64) -> Hasil<()> {
    let lecture = ambil_lecture_dan_pastikan(lecture_id, pelaku).await?;
    lecture.delete().await.map_err(sistem)
}

#[derive(Clone, Debug)]
pub struct KuisBaru {
    pub pass_score: i64,
    pub max_attempts: i64,
    pub show_answers: bool,
    pub questions: Vec<SoalBaru>,
}

pub struct KuisLengkap {
    pub quiz: Quiz,
    pub questions: Vec<QuizQuestion>,
}

pub async fn pasang_kuis(pelaku: &Pelaku, lecture_id: u64, input: KuisBaru) -> Hasil<Lecture> {
    periksa_kuis(input.pass_score, input.max_attempts, &input.questions)?;
    let mut lecture = ambil_lecture_dan_pastikan(lecture_id, pelaku).await?;
    let lecture_type = JenisLecture::Quiz.as_str().to_owned();
    update!(lecture {
        lecture_type: lecture_type.clone()
    })
    .await
    .map_err(sistem)?;
    lecture.lecture_type = lecture_type;

    let quiz = match Quiz::query()
        .filter(Quiz::lecture_id.eq(lecture_id))
        .first()
        .await
        .map_err(sistem)?
    {
        Some(mut existing) => {
            let pass_score = input.pass_score;
            let max_attempts = input.max_attempts;
            let show_answers = input.show_answers;
            update!(existing {
                pass_score,
                max_attempts,
                show_answers
            })
            .await
            .map_err(sistem)?;
            existing.pass_score = pass_score;
            existing.max_attempts = max_attempts;
            existing.show_answers = show_answers;
            existing
        }
        None => create!(Quiz {
            pass_score: input.pass_score,
            max_attempts: input.max_attempts,
            show_answers: input.show_answers,
            lecture_id,
        })
        .await
        .map_err(sistem)?,
    };
    QuizQuestion::query()
        .filter(QuizQuestion::quiz_id.eq(quiz.id))
        .delete()
        .await
        .map_err(sistem)?;
    for (i, soal) in input.questions.iter().enumerate() {
        let options = if soal.opsi.is_empty() {
            None
        } else {
            Some(Json(soal.opsi.clone()))
        };
        create!(QuizQuestion {
            prompt: soal.prompt.trim(),
            question_type: soal.jenis.as_str(),
            options,
            answer_index: soal.indeks_jawaban,
            order: i as i64,
            quiz_id: quiz.id,
        })
        .await
        .map_err(sistem)?;
    }
    Ok(lecture)
}

pub async fn ambil_kuis(pelaku: &Pelaku, lecture_id: u64) -> Hasil<Option<KuisLengkap>> {
    let lecture = Lecture::find(lecture_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Lecture tidak ditemukan"))?;
    let course = ambil_kursus(lecture.course_id).await?;
    pastikan_milik(&course, pelaku, pelaku.admin)?;
    let Some(quiz) = Quiz::query()
        .filter(Quiz::lecture_id.eq(lecture_id))
        .first()
        .await
        .map_err(sistem)?
    else {
        return Ok(None);
    };
    let questions = QuizQuestion::query()
        .filter(QuizQuestion::quiz_id.eq(quiz.id))
        .order_by(QuizQuestion::order)
        .order_by(QuizQuestion::id)
        .get()
        .await
        .map_err(sistem)?;
    Ok(Some(KuisLengkap { quiz, questions }))
}

// ---------------------------------------------------------------------------
// Artikel
// ---------------------------------------------------------------------------

pub async fn daftar_artikel_publik(limit: u64) -> Hasil<Paginator<Article>> {
    Article::query()
        .filter(Article::status.eq("published"))
        .order_by(Article::published_at.desc())
        .order_by(Article::created_at.desc())
        .order_by(Article::id.desc())
        .paginate(limit.clamp(1, 50))
        .await
        .map_err(sistem)
}

pub async fn ambil_artikel_publik(slug: &str) -> Hasil<Article> {
    Article::query()
        .filter(Article::slug.eq(slug) & Article::status.eq("published"))
        .first()
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Artikel tidak ditemukan"))
}

pub async fn daftar_artikel_admin(limit: u64) -> Hasil<Paginator<Article>> {
    Article::query()
        .order_by(Article::updated_at.desc())
        .order_by(Article::created_at.desc())
        .order_by(Article::id.desc())
        .paginate(limit.clamp(1, 100))
        .await
        .map_err(sistem)
}

pub async fn ambil_artikel_berdasarkan_slug(slug: &str) -> Hasil<Article> {
    Article::query()
        .filter(Article::slug.eq(slug))
        .first()
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Artikel tidak ditemukan"))
}

pub async fn ambil_artikel(id: u64) -> Hasil<Article> {
    Article::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Artikel tidak ditemukan"))
}

async fn slug_artikel_unik(basis: &str, kecuali_id: Option<u64>) -> Hasil<String> {
    let mut query = Article::query().filter(Article::slug.starts_with(basis));
    if let Some(id) = kecuali_id {
        query = query.filter(Article::id.ne(id));
    }
    let terpakai: HashSet<String> = query.pluck(Article::slug).await.map_err(sistem)?.into_iter().collect();
    Ok(slug_unik(basis, |calon| terpakai.contains(calon)))
}

#[derive(Clone, Debug)]
pub struct ArtikelBaru {
    pub title: String,
    pub excerpt: String,
    pub content: String,
    pub cover_url: Option<String>,
    pub status: StatusArtikel,
}

#[derive(Clone, Debug, Default)]
pub struct ArtikelTambal {
    pub title: Option<String>,
    pub excerpt: Option<String>,
    pub content: Option<String>,
    pub cover_url: Option<String>,
    pub status: Option<StatusArtikel>,
}

pub async fn buat_artikel(author_id: u64, input: ArtikelBaru) -> Hasil<Article> {
    let basis = slugify(&input.title);
    let basis = if basis.is_empty() { "artikel".to_owned() } else { basis };
    let slug = slug_artikel_unik(&basis, None).await?;
    let published_at: Option<Timestamp> = if input.status == StatusArtikel::Published {
        Some(laravel::now().into())
    } else {
        None
    };
    create!(Article {
        title: input.title.trim(),
        slug,
        excerpt: input.excerpt,
        content: input.content,
        cover_url: input.cover_url,
        status: input.status.as_str(),
        published_at,
        author_id,
    })
    .await
    .map_err(sistem)
}

pub async fn ubah_artikel(id: u64, tambal: ArtikelTambal) -> Hasil<Article> {
    let mut artikel = ambil_artikel(id).await?;
    let mut title_baru = artikel.title.clone();
    let mut slug_baru = artikel.slug.clone();
    if let Some(title) = &tambal.title {
        let basis = slugify(title);
        let basis = if basis.is_empty() { "artikel".to_owned() } else { basis };
        slug_baru = slug_artikel_unik(&basis, Some(id)).await?;
        title_baru = title.trim().to_owned();
    }
    let excerpt_baru = tambal.excerpt.unwrap_or_else(|| artikel.excerpt.clone());
    let content_baru = tambal.content.unwrap_or_else(|| artikel.content.clone());
    let cover_url_baru = tambal
        .cover_url
        .map(|c| if c.is_empty() { None } else { Some(c) })
        .unwrap_or_else(|| artikel.cover_url.clone());
    let mut status_baru = artikel.status.clone();
    let mut published_at_baru = artikel.published_at;
    if let Some(status) = tambal.status {
        let was_published = artikel.status == StatusArtikel::Published.as_str();
        status_baru = status.as_str().to_owned();
        if status == StatusArtikel::Published && !was_published {
            published_at_baru = Some(laravel::now().into());
        }
        if status == StatusArtikel::Draft {
            published_at_baru = None;
        }
    }
    update!(artikel {
        title: title_baru.clone(),
        slug: slug_baru.clone(),
        excerpt: excerpt_baru.clone(),
        content: content_baru.clone(),
        cover_url: cover_url_baru.clone(),
        status: status_baru.clone(),
        published_at: published_at_baru,
    })
    .await
    .map_err(sistem)?;
    artikel.title = title_baru;
    artikel.slug = slug_baru;
    artikel.excerpt = excerpt_baru;
    artikel.content = content_baru;
    artikel.cover_url = cover_url_baru;
    artikel.status = status_baru;
    artikel.published_at = published_at_baru;
    Ok(artikel)
}

pub async fn hapus_artikel(id: u64) -> Hasil<()> {
    let artikel = ambil_artikel(id).await?;
    artikel.delete().await.map_err(sistem)
}

// ---------------------------------------------------------------------------
// Kupon
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct KuponBaru {
    pub code: String,
    pub course_ids: Vec<u64>,
    pub jenis: JenisDiskon,
    pub nilai: i64,
    pub max_uses: i64,
    pub valid_until: Option<Timestamp>,
    pub is_active: bool,
}

#[derive(Clone, Debug, Default)]
pub struct KuponTambal {
    pub nilai: Option<i64>,
    pub max_uses: Option<i64>,
    pub valid_until: Option<Option<Timestamp>>,
    pub is_active: Option<bool>,
    pub course_ids: Option<Vec<u64>>,
}

pub struct KuponDenganCakupan {
    pub kupon: Coupon,
    pub course_ids: Vec<u64>,
}

async fn cakupan_kupon(coupon_id: u64) -> Hasil<Vec<u64>> {
    let rows = CouponCourse::query()
        .filter(CouponCourse::coupon_id.eq(coupon_id))
        .order_by(CouponCourse::id)
        .get()
        .await
        .map_err(sistem)?;
    Ok(rows.iter().map(|r| r.course_id).collect())
}

async fn pastikan_kursus_milik_mentor(mentor_id: u64, course_ids: &[u64]) -> Hasil<()> {
    if course_ids.is_empty() {
        return Ok(());
    }
    let unik: HashSet<u64> = course_ids.iter().copied().collect();
    let milik = Course::query()
        .filter(
            Course::id.is_in(unik.iter().copied().collect::<Vec<_>>())
                & Course::mentor_id.eq(mentor_id)
                & Course::status.ne("archived"),
        )
        .count()
        .await
        .map_err(sistem)?;
    if milik as usize != unik.len() {
        return Err(tidak_valid(
            "Ada kursus yang bukan milik Anda — kupon hanya boleh untuk kursus sendiri",
        ));
    }
    Ok(())
}

async fn ganti_cakupan_kupon(coupon_id: u64, course_ids: &[u64]) -> Hasil<()> {
    CouponCourse::query()
        .filter(CouponCourse::coupon_id.eq(coupon_id))
        .delete()
        .await
        .map_err(sistem)?;
    for course_id in course_ids {
        create!(CouponCourse {
            coupon_id,
            course_id: *course_id,
        })
        .await
        .map_err(sistem)?;
    }
    Ok(())
}

pub async fn buat_kupon(mentor_id: u64, input: KuponBaru) -> Hasil<KuponDenganCakupan> {
    periksa_pembuatan_kupon(input.jenis, input.nilai)?;
    pastikan_kursus_milik_mentor(mentor_id, &input.course_ids).await?;
    let code = normalisasi_kode(&input.code);
    let sudah_ada = Coupon::query()
        .filter(Coupon::code.eq(&code))
        .exists()
        .await
        .map_err(sistem)?;
    if sudah_ada {
        return Err(konflik("Kode kupon sudah dipakai"));
    }
    let kupon = create!(Coupon {
        code: code.clone(),
        discount_type: input.jenis.as_str(),
        discount_value: input.nilai,
        max_uses: input.max_uses,
        valid_until: input.valid_until,
        is_active: input.is_active,
        mentor_id,
    })
    .await
    .map_err(sistem)?;
    ganti_cakupan_kupon(kupon.id, &input.course_ids).await?;
    Ok(KuponDenganCakupan {
        kupon,
        course_ids: input.course_ids,
    })
}

pub async fn daftar_kupon(mentor_id: Option<u64>, limit: u64) -> Hasil<(Vec<KuponDenganCakupan>, u64)> {
    let mut query = Coupon::query().filter(Coupon::id.gt(0));
    if let Some(mentor_id) = mentor_id {
        query = query.filter(Coupon::mentor_id.eq(mentor_id));
    }
    let rows = query
        .order_by(Coupon::created_at.desc())
        .order_by(Coupon::id.desc())
        .paginate(limit.clamp(1, 100))
        .await
        .map_err(sistem)?;
    let total = rows.total();
    let mut hasil = Vec::new();
    for kupon in rows.items().iter().cloned() {
        let course_ids = cakupan_kupon(kupon.id).await?;
        hasil.push(KuponDenganCakupan { kupon, course_ids });
    }
    Ok((hasil, total))
}

async fn ambil_kupon(id: u64) -> Hasil<Coupon> {
    Coupon::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Kupon tidak ditemukan"))
}

pub async fn ubah_kupon(id: u64, pelaku: &Pelaku, tambal: KuponTambal) -> Hasil<KuponDenganCakupan> {
    let mut kupon = ambil_kupon(id).await?;
    if !pelaku.admin && kupon.mentor_id != pelaku.user_id {
        return Err(tidak_berizin("Kupon ini bukan milik Anda"));
    }
    if let Some(course_ids) = &tambal.course_ids {
        pastikan_kursus_milik_mentor(kupon.mentor_id, course_ids).await?;
    }
    let mut discount_value_baru = kupon.discount_value;
    if let Some(nilai) = tambal.nilai {
        let jenis = JenisDiskon::dari_str(&kupon.discount_type).unwrap_or(JenisDiskon::Fixed);
        periksa_pembuatan_kupon(jenis, nilai)?;
        discount_value_baru = nilai;
    }
    let max_uses_baru = tambal.max_uses.unwrap_or(kupon.max_uses);
    let valid_until_baru = tambal.valid_until.unwrap_or(kupon.valid_until);
    let is_active_baru = tambal.is_active.unwrap_or(kupon.is_active);
    update!(kupon {
        discount_value: discount_value_baru,
        max_uses: max_uses_baru,
        valid_until: valid_until_baru,
        is_active: is_active_baru,
    })
    .await
    .map_err(sistem)?;
    kupon.discount_value = discount_value_baru;
    kupon.max_uses = max_uses_baru;
    kupon.valid_until = valid_until_baru;
    kupon.is_active = is_active_baru;
    if let Some(course_ids) = &tambal.course_ids {
        ganti_cakupan_kupon(kupon.id, course_ids).await?;
    }
    let course_ids = cakupan_kupon(kupon.id).await?;
    Ok(KuponDenganCakupan { kupon, course_ids })
}

pub async fn hapus_kupon(id: u64, pelaku: &Pelaku) -> Hasil<()> {
    let kupon = ambil_kupon(id).await?;
    if !pelaku.admin && kupon.mentor_id != pelaku.user_id {
        return Err(tidak_berizin("Kupon ini bukan milik Anda"));
    }
    kupon.delete().await.map_err(sistem)
}

/// Validasi kupon untuk satu pembelian kursus (dipakai modul pembayaran
/// lewat kontrak). Cakupan kosong = semua kursus milik mentor kupon.
pub async fn validasi_kupon_untuk_beli(code: &str, harga: i64, course_id: Option<u64>) -> Hasil<HasilKupon> {
    let code = normalisasi_kode(code);
    let kupon = Coupon::query()
        .filter(Coupon::code.eq(&code))
        .first()
        .await
        .map_err(sistem)?;
    let fakta = |k: &Coupon| FaktaKupon {
        aktif: k.is_active,
        valid_until: k.valid_until,
        max_uses: k.max_uses,
        used_count: k.used_count,
        jenis: JenisDiskon::dari_str(&k.discount_type).unwrap_or(JenisDiskon::Fixed),
        nilai: k.discount_value,
    };
    let Some(kupon) = kupon else {
        let mati = FaktaKupon {
            aktif: false,
            valid_until: None,
            max_uses: 0,
            used_count: 0,
            jenis: JenisDiskon::Fixed,
            nilai: 0,
        };
        return validasi_kupon(&mati, laravel::now().into(), harga, true);
    };
    let berlaku = match course_id {
        None => true,
        Some(course_id) => {
            let cakupan = cakupan_kupon(kupon.id).await?;
            if cakupan.is_empty() {
                Course::query()
                    .filter(Course::id.eq(course_id) & Course::mentor_id.eq(kupon.mentor_id))
                    .exists()
                    .await
                    .map_err(sistem)?
            } else {
                cakupan.contains(&course_id)
            }
        }
    };
    validasi_kupon(&fakta(&kupon), laravel::now().into(), harga, berlaku)
}

/// Naikkan pemakaian setelah pembayaran lunas.
pub async fn tandai_kupon_terpakai(code: &str) -> Hasil<()> {
    let code = normalisasi_kode(code);
    let Some(mut kupon) = Coupon::query()
        .filter(Coupon::code.eq(&code))
        .first()
        .await
        .map_err(sistem)?
    else {
        return Ok(());
    };
    let used_count = kupon.used_count + 1;
    update!(kupon { used_count }).await.map_err(sistem)?;
    kupon.used_count = used_count;
    Ok(())
}
