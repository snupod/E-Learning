//! Kasus pakai modul belajar. Handler menerjemahkan HTTP menjadi panggilan ke sini;
//! aturan murni ada di `domain`, pemetaan database di `models`.
//!
//! Akses katalog hanya lewat API publik katalog (`crate::modules::katalog`):
//! model yang terdeklarasi publik di `mod.rs` katalog dipakai untuk baca
//! kursus/item/kuis, dan `template_tersimpan` lewat actions publik katalog.
//! Penulisan counter kursus lewat kontrak kernel `PencatatStatistikKursus`.

use std::collections::{HashMap, HashSet};

use laravel::db::Json;
use laravel::mail::{self, Attachment, Message};
use laravel::model::{create, update};
use laravel::time::Timestamp;

use super::domain::{
    DataSertifikatPdf, FaktaPosisiVideo, HasilTugasMcq, JawabanKuis, JawabanTugas, JenisSoalKuis, JenisTugas,
    LEASE_RENDER_MENIT, MAKS_PERCOBAAN_RENDER, SoalKuis, SoalTugas, StatusPercobaan, SumberEnrollment,
    TransisiSelesaiKursus, boleh_klaim_render, boleh_kumpul_ulang_esai, boleh_kumpul_ulang_mcq, boleh_mencoba_baru,
    boleh_tandai_selesai, boleh_terbit, cocokkan_jawaban, format_kode, item_dihitung_selesai, kode_valid,
    kunci_lampiran_valid, kunci_pdf_sertifikat, lulus_dari_nilai_manual, nilai_kuis, nilai_tugas_mcq,
    normalisasi_isi_catatan, normalisasi_kode, pemilik_atau_admin, percobaan_berikutnya, periksa_enroll_baru,
    periksa_grant_manual, periksa_nilai_manual, periksa_nilai_tugas, periksa_posisi_video, periksa_tugas_baru,
    persen_selesai, pisahkan_jawaban, render_pdf_sertifikat, samarkan_email, sisa_percobaan, sisa_percobaan_tugas,
    statistik_koleksi, sudah_ditempatkan, transisi_selesai_kursus, tugas_dihitung_selesai,
};
use super::models::{
    Assignment, AssignmentQuestion, AssignmentSubmission, Certificate, Enrollment, LectureProgress, MetaSertifikat,
    Note, PosisiMeta, QuizAttempt, TemplateMeta,
};
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::pemeriksa_tugas_kursus::{HitunganTugas, PetaKurikulum};
use crate::kernel::kontrak::pencatat_statistik_kursus::PencatatStatistikKursus;
use crate::kernel::kontrak::pendaftar_media::{BerkasSertifikat, PendaftarMedia};
use crate::kernel::kontrak::pengirim_notifikasi::{PengirimNotifikasi, RefTujuan};
use crate::kernel::kontrak::penyedia_enrollment::RingkasanEnrollment;
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::models::{Role, User};
use crate::modules::katalog::actions as katalog_actions;
use crate::modules::katalog::models::{Category, Course, Lecture, Quiz, QuizQuestion, Section, SubSection};

type Hasil<T> = Result<T, Galat>;

fn sistem(galat: laravel::Error) -> Galat {
    Galat::baru(JenisGalat::Sistem, galat.to_string())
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

fn sekarang() -> Timestamp {
    laravel::now().into()
}

fn detik_sejak(mulai: Timestamp) -> i64 {
    (laravel::now().timestamp() - mulai).as_secs() as i64
}

fn lease_berakhir() -> Timestamp {
    laravel::now().timestamp() + jiff::Span::new().minutes(LEASE_RENDER_MENIT)
}

/// Pelaku operasi belajar. `admin`/`mentor` dipasok handler dari peran
/// pengguna modul identitas; handler adalah satu-satunya penerjemah peran.
#[derive(Clone, Copy, Debug)]
pub struct Pelaku {
    pub user_id: u64,
    pub admin: bool,
    pub mentor: bool,
}

// ---------------------------------------------------------------------------
// Pembantu akses katalog (API publik) dan enrollment lokal
// ---------------------------------------------------------------------------

async fn ambil_course(id: u64) -> Hasil<Course> {
    Course::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Course tidak ditemukan"))
}

async fn ambil_item(course_id: u64, lecture_id: u64) -> Hasil<Lecture> {
    Lecture::query()
        .filter(Lecture::id.eq(lecture_id) & Lecture::course_id.eq(course_id))
        .first()
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Lecture tidak ditemukan di course ini"))
}

async fn ambil_kuis_item(lecture_id: u64) -> Hasil<Option<(Quiz, Vec<QuizQuestion>)>> {
    let Some(quiz) = Quiz::query()
        .filter(Quiz::lecture_id.eq(lecture_id))
        .first()
        .await
        .map_err(sistem)?
    else {
        return Ok(None);
    };
    let daftar_soal = QuizQuestion::query()
        .filter(QuizQuestion::quiz_id.eq(quiz.id))
        .order_by(QuizQuestion::order)
        .order_by(QuizQuestion::id)
        .get()
        .await
        .map_err(sistem)?;
    Ok(Some((quiz, daftar_soal)))
}

fn pastikan_manager(course: &Course, pelaku: &Pelaku) -> Hasil<()> {
    if course.mentor_id == pelaku.user_id || pelaku.admin {
        Ok(())
    } else {
        Err(tidak_berizin("Bukan course milik Anda"))
    }
}

async fn ambil_enrollment_opsi(user_id: u64, course_id: u64) -> Hasil<Option<Enrollment>> {
    Enrollment::query()
        .filter(Enrollment::user_id.eq(user_id) & Enrollment::course_id.eq(course_id))
        .first()
        .await
        .map_err(sistem)
}

async fn ambil_enrollment_saya(user_id: u64, course_id: u64) -> Hasil<Enrollment> {
    ambil_enrollment_opsi(user_id, course_id)
        .await?
        .ok_or_else(|| tidak_berizin("Anda belum terdaftar di course ini"))
}

/// API publik untuk sosial (lebih lanjut; sosial boleh mengimpor belajar):
/// benarkah pengguna terdaftar pada kursus ini?
pub async fn apakah_terdaftar(user_id: u64, course_id: u64) -> Hasil<bool> {
    Ok(ambil_enrollment_opsi(user_id, course_id).await?.is_some())
}

/// API publik untuk sosial: semua user_id peserta kursus (penerima fan-out
/// pengumuman), terurut id enrollment.
pub async fn daftar_penerima_pengumuman(course_id: u64) -> Hasil<Vec<u64>> {
    let rows = Enrollment::query()
        .filter(Enrollment::course_id.eq(course_id))
        .order_by(Enrollment::id)
        .get()
        .await
        .map_err(sistem)?;
    Ok(rows.into_iter().map(|r| r.user_id).collect())
}

async fn pastikan_pembaca(course: &Course, pelaku: &Pelaku) -> Hasil<()> {
    if course.mentor_id == pelaku.user_id || pelaku.admin {
        return Ok(());
    }
    if ambil_enrollment_opsi(pelaku.user_id, course.id).await?.is_some() {
        return Ok(());
    }
    Err(tidak_berizin("Khusus peserta course ini"))
}

/// Titik kontrak notifikasi sosial: pesan sambutan/ucapan selamat dari mentor
/// dikirim lewat kontrak kernel `PengirimNotifikasi` (implementasinya adaptor
/// ke modul sosial di `src/adaptor/`); belajar tidak mengimpor sosial. Kegagalan pengiriman
/// tidak menggagalkan enroll/progres yang sudah tersimpan (best-effort,
/// seperti pola notifikasi internal sosial).
async fn kirim_notifikasi_pesan(user_id: u64, course_id: u64, jenis: &str, judul: &str, isi: &str) {
    let pengirim = laravel::resolve::<dyn PengirimNotifikasi>().await;
    if let Ok(pengirim) = pengirim {
        let _ = pengirim
            .kirim_ke_satu(
                user_id,
                jenis,
                judul,
                isi,
                Some(RefTujuan {
                    jenis_ref: Some("course".to_owned()),
                    id: Some(course_id.to_string()),
                    course_id: Some(course_id),
                }),
            )
            .await;
    }
}

/// Sinkronkan counter siswa kursus lewat kontrak kernel
/// `PencatatStatistikKursus` (implementasinya adaptor ke katalog); belajar
/// hanya menulis jumlah siswa, rating milik sosial tidak disentuh.
pub async fn sinkronkan_counter_siswa(course_id: u64) -> Hasil<()> {
    let jumlah: i64 = Enrollment::query()
        .filter(Enrollment::course_id.eq(course_id))
        .count()
        .await
        .map_err(sistem)? as i64;
    let pencatat = laravel::resolve::<dyn PencatatStatistikKursus>()
        .await
        .map_err(sistem)?;
    pencatat.catat_jumlah_siswa(course_id, jumlah).await
}

// ---------------------------------------------------------------------------
// Enrollment
// ---------------------------------------------------------------------------

pub async fn enroll(pelaku: &Pelaku, course_id: u64, sumber: SumberEnrollment) -> Hasil<Enrollment> {
    let course = ambil_course(course_id).await?;
    let bebas = pemilik_atau_admin(pelaku.admin, course.mentor_id, pelaku.user_id);
    let sudah = ambil_enrollment_opsi(pelaku.user_id, course_id).await?.is_some();
    periksa_enroll_baru(course.status == "published", bebas, sudah, course.price, sumber)?;
    let created = create!(Enrollment {
        user_id: pelaku.user_id,
        course_id,
        source: sumber.as_str(),
    })
    .await
    .map_err(sistem)?;
    sinkronkan_counter_siswa(course_id).await?;
    if !course.welcome_message.trim().is_empty() {
        kirim_notifikasi_pesan(
            pelaku.user_id,
            course_id,
            "course_welcome",
            &format!("Selamat datang di \"{}\"", course.title),
            &course.welcome_message,
        )
        .await;
    }
    Ok(created)
}

/// Grant manual oleh admin: duplikat mengembalikan enrollment lama apa adanya.
pub async fn grant_manual(pelaku: &Pelaku, target_user_id: u64, course_id: u64) -> Hasil<Enrollment> {
    if !pelaku.admin {
        return Err(tidak_berizin("Khusus admin"));
    }
    let _target = User::find(target_user_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("User target tidak ditemukan"))?;
    let course = ambil_course(course_id).await?;
    if let Some(existing) = ambil_enrollment_opsi(target_user_id, course_id).await? {
        return Ok(existing);
    }
    periksa_grant_manual(course.status == "published")?;
    let created = create!(Enrollment {
        user_id: target_user_id,
        course_id,
        source: SumberEnrollment::Manual.as_str(),
    })
    .await
    .map_err(sistem)?;
    sinkronkan_counter_siswa(course_id).await?;
    Ok(created)
}

pub async fn enrollment_saya(user_id: u64, course_id: u64) -> Hasil<Enrollment> {
    ambil_enrollment_saya(user_id, course_id).await
}

#[derive(Clone, Debug)]
pub struct EnrollmentDenganCourse {
    pub enrollment: Enrollment,
    pub course_title: String,
    pub course_slug: String,
    pub course_status: String,
    pub price: i64,
    pub currency: String,
    pub thumbnail_key: String,
    pub mentor_id: u64,
    pub lecture_count: i64,
}

pub async fn daftar_enrollment_saya(user_id: u64, page: u64, limit: u64) -> Hasil<(Vec<EnrollmentDenganCourse>, i64)> {
    let page = page.max(1);
    let per_page = limit.clamp(1, 50);
    let total: i64 = Enrollment::query()
        .filter(Enrollment::user_id.eq(user_id))
        .count()
        .await
        .map_err(sistem)? as i64;
    let rows = Enrollment::query()
        .filter(Enrollment::user_id.eq(user_id))
        .order_by(Enrollment::created_at.desc())
        .order_by(Enrollment::id.desc())
        .for_page(page, per_page)
        .get()
        .await
        .map_err(sistem)?;
    let course_ids: Vec<u64> = rows
        .iter()
        .map(|r| r.course_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let daftar_course: Vec<Course> = if course_ids.is_empty() {
        Vec::new()
    } else {
        Course::query()
            .filter(Course::id.is_in(course_ids.clone()))
            .get()
            .await
            .map_err(sistem)?
    };
    let daftar_item_semua: Vec<Lecture> = if course_ids.is_empty() {
        Vec::new()
    } else {
        Lecture::query()
            .filter(Lecture::course_id.is_in(course_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let mut hitung_item: HashMap<u64, i64> = HashMap::new();
    for item in &daftar_item_semua {
        *hitung_item.entry(item.course_id).or_default() += 1;
    }
    let mut peta_course: HashMap<u64, Course> = HashMap::new();
    for course in daftar_course {
        peta_course.insert(course.id, course);
    }
    let mut hasil = Vec::new();
    for row in rows {
        let Some(course) = peta_course.get(&row.course_id) else {
            continue;
        };
        hasil.push(EnrollmentDenganCourse {
            lecture_count: hitung_item.get(&row.course_id).copied().unwrap_or(0),
            enrollment: row,
            course_title: course.title.clone(),
            course_slug: course.slug.clone(),
            course_status: course.status.clone(),
            price: course.price,
            currency: course.currency.clone(),
            thumbnail_key: course.thumbnail_key.clone(),
            mentor_id: course.mentor_id,
        });
    }
    Ok((hasil, total))
}

#[derive(Clone, Debug)]
pub struct PesertaMentor {
    pub enrollment_id: u64,
    pub course_id: u64,
    pub course_title: String,
    pub user_id: u64,
    pub user_name: String,
    pub percent: i64,
    pub completed_at: Option<Timestamp>,
    pub enrolled_at: Timestamp,
}

pub async fn peserta_mentor(pelaku: &Pelaku) -> Hasil<Vec<PesertaMentor>> {
    if !pelaku.mentor && !pelaku.admin {
        return Err(tidak_berizin("Khusus mentor"));
    }
    let daftar_milik: Vec<Course> = Course::query()
        .filter(Course::mentor_id.eq(pelaku.user_id))
        .get()
        .await
        .map_err(sistem)?;
    let judul_by_id: HashMap<u64, String> = daftar_milik.iter().map(|c| (c.id, c.title.clone())).collect();
    let course_ids: Vec<u64> = daftar_milik.iter().map(|c| c.id).collect();
    if course_ids.is_empty() {
        return Ok(Vec::new());
    }
    let rows = Enrollment::query()
        .filter(Enrollment::course_id.is_in(course_ids))
        .order_by(Enrollment::created_at.desc())
        .order_by(Enrollment::id.desc())
        .limit(200)
        .get()
        .await
        .map_err(sistem)?;
    let user_ids: Vec<u64> = rows
        .iter()
        .map(|r| r.user_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let daftar_orang: Vec<User> = if user_ids.is_empty() {
        Vec::new()
    } else {
        User::query()
            .filter(User::id.is_in(user_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let orang_by_id: HashMap<u64, User> = daftar_orang.into_iter().map(|u| (u.id, u)).collect();
    let mut hasil = Vec::new();
    for row in rows {
        let Some(orang) = orang_by_id.get(&row.user_id) else {
            continue;
        };
        if orang.role != Role::Student {
            continue;
        }
        hasil.push(PesertaMentor {
            enrollment_id: row.id,
            course_id: row.course_id,
            course_title: judul_by_id
                .get(&row.course_id)
                .cloned()
                .unwrap_or_else(|| "Kursus".to_owned()),
            user_id: row.user_id,
            user_name: orang.name.clone(),
            percent: row.progress_percent,
            completed_at: row.completed_at,
            enrolled_at: row.created_at,
        });
    }
    Ok(hasil)
}

// ---------------------------------------------------------------------------
// Progres belajar
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct LaporanProgres {
    pub enrollment_id: u64,
    pub course_id: u64,
    pub done: i64,
    pub total: i64,
    pub percent: i64,
    pub completed_at: Option<Timestamp>,
    pub lecture_ids: Vec<u64>,
    pub positions: HashMap<u64, i64>,
}

async fn hitung_metrik(enrollment: &Enrollment) -> Hasil<LaporanProgres> {
    let course_id = enrollment.course_id;
    let daftar_item: Vec<Lecture> = Lecture::query()
        .filter(Lecture::course_id.eq(course_id))
        .get()
        .await
        .map_err(sistem)?;
    let daftar_tugas_terpasang: Vec<Assignment> = Assignment::query()
        .filter(
            Assignment::course_id.eq(course_id)
                & (Assignment::sub_section_id.is_not_null() | Assignment::section_id.is_not_null()),
        )
        .get()
        .await
        .map_err(sistem)?;
    let baris_progres: Vec<LectureProgress> = LectureProgress::query()
        .filter(LectureProgress::enrollment_id.eq(enrollment.id))
        .get()
        .await
        .map_err(sistem)?;
    let quiz_item_ids: Vec<u64> = daftar_item
        .iter()
        .filter(|i| i.lecture_type == "quiz")
        .map(|i| i.id)
        .collect();
    let daftar_kuis: Vec<Quiz> = if quiz_item_ids.is_empty() {
        Vec::new()
    } else {
        Quiz::query()
            .filter(Quiz::lecture_id.is_in(quiz_item_ids.clone()))
            .get()
            .await
            .map_err(sistem)?
    };
    let kuis_by_item: HashMap<u64, Quiz> = daftar_kuis.into_iter().map(|q| (q.lecture_id, q)).collect();
    let daftar_percobaan: Vec<QuizAttempt> = if quiz_item_ids.is_empty() {
        Vec::new()
    } else {
        QuizAttempt::query()
            .filter(QuizAttempt::user_id.eq(enrollment.user_id) & QuizAttempt::lecture_id.is_in(quiz_item_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let tugas_ids: Vec<u64> = daftar_tugas_terpasang.iter().map(|t| t.id).collect();
    let daftar_kumpul_dinilai: Vec<AssignmentSubmission> = if tugas_ids.is_empty() {
        Vec::new()
    } else {
        AssignmentSubmission::query()
            .filter(
                AssignmentSubmission::course_id.eq(course_id)
                    & AssignmentSubmission::student_id.eq(enrollment.user_id)
                    & AssignmentSubmission::assignment_id.is_in(tugas_ids)
                    & AssignmentSubmission::status.eq("graded"),
            )
            .get()
            .await
            .map_err(sistem)?
    };

    let baris_selesai: HashSet<u64> = baris_progres
        .iter()
        .filter(|r| r.completed)
        .map(|r| r.lecture_id)
        .collect();
    let mut quiz_lulus: HashSet<u64> = HashSet::new();
    let mut hitung_percobaan: HashMap<u64, i64> = HashMap::new();
    for attempt in &daftar_percobaan {
        *hitung_percobaan.entry(attempt.lecture_id).or_default() += 1;
        if attempt.passed {
            quiz_lulus.insert(attempt.lecture_id);
        }
    }
    let mut lecture_ids_selesai: Vec<u64> = Vec::new();
    for item in &daftar_item {
        let maks = kuis_by_item.get(&item.id).map(|q| q.max_attempts).unwrap_or(0);
        if item_dihitung_selesai(
            &item.lecture_type,
            baris_selesai.contains(&item.id),
            quiz_lulus.contains(&item.id),
            hitung_percobaan.get(&item.id).copied().unwrap_or(0),
            maks,
        ) {
            lecture_ids_selesai.push(item.id);
        }
    }
    let tugas_by_id: HashMap<u64, Assignment> = daftar_tugas_terpasang.iter().map(|t| (t.id, t.clone())).collect();
    let mut tugas_selesai: HashSet<u64> = HashSet::new();
    for kumpul in &daftar_kumpul_dinilai {
        let Some(tugas) = tugas_by_id.get(&kumpul.assignment_id) else {
            continue;
        };
        if tugas_dihitung_selesai(
            &tugas.assignment_type,
            true,
            kumpul.passed,
            kumpul.score.unwrap_or(0),
            tugas.pass_score,
            kumpul.attempts_used,
            tugas.max_attempts,
        ) {
            tugas_selesai.insert(kumpul.assignment_id);
        }
    }
    let total = daftar_item.len() as i64 + daftar_tugas_terpasang.len() as i64;
    let done = lecture_ids_selesai.len() as i64 + tugas_selesai.len() as i64;
    let percent = persen_selesai(done, total);
    let mut positions: HashMap<u64, i64> = HashMap::new();
    for row in &baris_progres {
        if row.position_sec > 0 {
            positions.insert(row.lecture_id, row.position_sec);
        }
    }
    let completed_at = if percent >= 100 && total > 0 {
        enrollment.completed_at
    } else {
        None
    };
    Ok(LaporanProgres {
        enrollment_id: enrollment.id,
        course_id,
        done,
        total,
        percent,
        completed_at,
        lecture_ids: lecture_ids_selesai,
        positions,
    })
}

/// Hitung ulang progres dan simpan percent/completedAt pada enrollment.
pub async fn hitung_ulang_progres(enrollment: &Enrollment) -> Hasil<LaporanProgres> {
    let mut metrik = hitung_metrik(enrollment).await?;
    let transisi = transisi_selesai_kursus(metrik.percent, metrik.total, enrollment.completed_at.is_some());
    let mut completed_at = enrollment.completed_at;
    let mut selesai_baru = false;
    match transisi {
        TransisiSelesaiKursus::BaruSelesai => {
            completed_at = Some(sekarang());
            selesai_baru = true;
        }
        TransisiSelesaiKursus::BatalSelesai => completed_at = None,
        TransisiSelesaiKursus::Tetap => {}
    }
    let mut enr = enrollment.clone();
    let percent = metrik.percent;
    let completed_at_simpan = completed_at;
    update!(enr {
        progress_percent: percent,
        completed_at: completed_at_simpan
    })
    .await
    .map_err(sistem)?;
    metrik.completed_at = completed_at;
    if selesai_baru
        && let Ok(course) = ambil_course(enrollment.course_id).await
        && !course.congrats_message.trim().is_empty()
    {
        kirim_notifikasi_pesan(
            enrollment.user_id,
            enrollment.course_id,
            "course_congrats",
            &format!("Selamat! Anda menyelesaikan \"{}\"", course.title),
            &course.congrats_message,
        )
        .await;
    }
    Ok(metrik)
}

pub async fn hitung_ulang_progres_untuk(user_id: u64, course_id: u64) -> Hasil<Option<LaporanProgres>> {
    match ambil_enrollment_opsi(user_id, course_id).await? {
        Some(enr) => Ok(Some(hitung_ulang_progres(&enr).await?)),
        None => Ok(None),
    }
}

pub async fn ambil_progres(user_id: u64, course_id: u64) -> Hasil<LaporanProgres> {
    let enr = ambil_enrollment_saya(user_id, course_id).await?;
    hitung_metrik(&enr).await
}

async fn baris_progres_opsi(enrollment_id: u64, lecture_id: u64) -> Hasil<Option<LectureProgress>> {
    LectureProgress::query()
        .filter(LectureProgress::enrollment_id.eq(enrollment_id) & LectureProgress::lecture_id.eq(lecture_id))
        .first()
        .await
        .map_err(sistem)
}

async fn tandai_baris_selesai(enrollment_id: u64, lecture_id: u64, course_id: u64) -> Hasil<()> {
    let now = sekarang();
    match baris_progres_opsi(enrollment_id, lecture_id).await? {
        Some(mut baris) => {
            let completed_at = Some(now);
            update!(baris {
                completed: true,
                completed_at,
                course_id
            })
            .await
            .map_err(sistem)?;
            baris.completed = true;
            baris.completed_at = completed_at;
            baris.course_id = course_id;
        }
        None => {
            create!(LectureProgress {
                enrollment_id,
                lecture_id,
                course_id,
                completed: true,
                completed_at: now,
            })
            .await
            .map_err(sistem)?;
        }
    }
    Ok(())
}

pub async fn tandai_selesai(user_id: u64, course_id: u64, lecture_id: u64) -> Hasil<LaporanProgres> {
    let enr = ambil_enrollment_saya(user_id, course_id).await?;
    let item = ambil_item(course_id, lecture_id).await?;
    let baris = baris_progres_opsi(enr.id, lecture_id).await?;
    let video_tuntas = baris.as_ref().is_some_and(|b| b.completed || b.video_finished);
    let quiz_lulus = QuizAttempt::query()
        .filter(
            QuizAttempt::lecture_id.eq(lecture_id) & QuizAttempt::user_id.eq(user_id) & QuizAttempt::passed.eq(true),
        )
        .exists()
        .await
        .map_err(sistem)?;
    let mut quiz_habis = false;
    if let Some((quiz, _soal)) = ambil_kuis_item(lecture_id).await? {
        let jumlah: i64 = QuizAttempt::query()
            .filter(QuizAttempt::lecture_id.eq(lecture_id) & QuizAttempt::user_id.eq(user_id))
            .count()
            .await
            .map_err(sistem)? as i64;
        quiz_habis = quiz.max_attempts > 0 && jumlah >= quiz.max_attempts;
    }
    boleh_tandai_selesai(&item.lecture_type, video_tuntas, quiz_lulus, quiz_habis)?;
    tandai_baris_selesai(enr.id, lecture_id, course_id).await?;
    hitung_ulang_progres(&enr).await
}

pub async fn simpan_posisi(
    user_id: u64,
    course_id: u64,
    lecture_id: u64,
    position_sec: i64,
    duration_sec: Option<i64>,
    finished: Option<bool>,
) -> Hasil<()> {
    let enr = ambil_enrollment_saya(user_id, course_id).await?;
    let item = ambil_item(course_id, lecture_id).await?;
    let is_video = item.lecture_type == "video";
    let existing = baris_progres_opsi(enr.id, lecture_id).await?;
    let mut video_started_at: Option<Timestamp> = None;
    let mut prev_finished = false;
    if is_video {
        prev_finished = existing.as_ref().is_some_and(|b| b.completed || b.video_finished);
        let started = if position_sec == 0 {
            Some(sekarang())
        } else {
            existing.as_ref().and_then(|b| b.video_started_at)
        };
        let elapsed = started.map(detik_sejak).unwrap_or(0);
        periksa_posisi_video(&FaktaPosisiVideo {
            position_sec,
            elapsed_sec: elapsed,
            ada_mulai: started.is_some(),
            sudah_tuntas: prev_finished,
            finished_flag: finished.unwrap_or(false),
            duration_sec,
        })?;
        video_started_at = started;
    }
    let now = sekarang();
    let video_finished = if is_video {
        finished.unwrap_or(false) || prev_finished
    } else {
        false
    };
    match existing {
        Some(mut baris) => {
            let terakhir = Some(now);
            let mulai = if is_video {
                video_started_at
            } else {
                baris.video_started_at
            };
            let tuntas = if is_video { video_finished } else { baris.video_finished };
            update!(baris {
                position_sec,
                last_watched_at: terakhir,
                video_started_at: mulai,
                video_finished: tuntas
            })
            .await
            .map_err(sistem)?;
            baris.position_sec = position_sec;
            baris.last_watched_at = terakhir;
            if is_video {
                baris.video_started_at = video_started_at;
                baris.video_finished = video_finished;
            }
        }
        None => {
            create!(LectureProgress {
                enrollment_id: enr.id,
                lecture_id,
                course_id,
                position_sec,
                video_started_at,
                video_finished,
                last_watched_at: now,
            })
            .await
            .map_err(sistem)?;
        }
    }
    let mut enr_mut = enr.clone();
    let terakhir_id = Some(lecture_id);
    update!(enr_mut {
        last_lecture_id: terakhir_id
    })
    .await
    .map_err(sistem)?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Pembelajaran: tampilan kursus/item dan percobaan kuis
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct TampilanKursus {
    pub course: Course,
    pub mentor_name: String,
    pub category: Option<Category>,
    pub daftar_bab: Vec<Section>,
    pub daftar_sub_bab: Vec<SubSection>,
    pub daftar_item: Vec<Lecture>,
}

pub async fn tampilan_kursus(pelaku: &Pelaku, course_id: u64) -> Hasil<TampilanKursus> {
    let course = ambil_course(course_id).await?;
    let can_preview = pemilik_atau_admin(pelaku.admin, course.mentor_id, pelaku.user_id);
    if !can_preview {
        ambil_enrollment_saya(pelaku.user_id, course_id).await?;
    }
    if course.status != "published" && course.status != "archived" && !can_preview {
        return Err(tidak_berizin("Course belum terbit"));
    }
    let mentor_name = User::find(course.mentor_id)
        .await
        .map_err(sistem)?
        .map(|u| u.name)
        .unwrap_or_else(|| "Mentor".to_owned());
    let category = match course.category_id {
        Some(cid) => Category::find(cid).await.map_err(sistem)?,
        None => None,
    };
    let daftar_bab = Section::query()
        .filter(Section::course_id.eq(course_id))
        .order_by(Section::order)
        .order_by(Section::id)
        .get()
        .await
        .map_err(sistem)?;
    let daftar_sub_bab = SubSection::query()
        .filter(SubSection::course_id.eq(course_id))
        .order_by(SubSection::order)
        .order_by(SubSection::id)
        .get()
        .await
        .map_err(sistem)?;
    let daftar_item = Lecture::query()
        .filter(Lecture::course_id.eq(course_id))
        .order_by(Lecture::order)
        .order_by(Lecture::id)
        .get()
        .await
        .map_err(sistem)?;
    Ok(TampilanKursus {
        course,
        mentor_name,
        category,
        daftar_bab,
        daftar_sub_bab,
        daftar_item,
    })
}

#[derive(Clone, Debug)]
pub struct QuizTampilan {
    pub quiz: Quiz,
    pub daftar_soal: Vec<QuizQuestion>,
    pub attempts_used: i64,
    pub attempts_left: i64,
    pub passed: bool,
    pub best_score: Option<i64>,
    pub pending_review: bool,
    pub essay_count: i64,
    pub percobaan_terakhir: Option<PercobaanRingkas>,
}

#[derive(Clone, Debug)]
pub struct TampilanItem {
    pub course: Course,
    pub item: Lecture,
    pub quiz: Option<QuizTampilan>,
}

pub async fn tampilan_item(pelaku: &Pelaku, course_id: u64, lecture_id: u64) -> Hasil<TampilanItem> {
    let course = ambil_course(course_id).await?;
    let item = ambil_item(course_id, lecture_id).await?;
    let can_preview = pemilik_atau_admin(pelaku.admin, course.mentor_id, pelaku.user_id);
    if !can_preview {
        ambil_enrollment_saya(pelaku.user_id, course_id).await?;
    } else {
        let _ = ambil_enrollment_opsi(pelaku.user_id, course_id).await?;
    }
    let mut quiz_tampilan: Option<QuizTampilan> = None;
    if item.lecture_type == "quiz"
        && let Some((quiz, daftar_soal)) = ambil_kuis_item(lecture_id).await?
    {
        let used: i64 = QuizAttempt::query()
            .filter(QuizAttempt::lecture_id.eq(lecture_id) & QuizAttempt::user_id.eq(pelaku.user_id))
            .count()
            .await
            .map_err(sistem)? as i64;
        let passed = QuizAttempt::query()
            .filter(
                QuizAttempt::lecture_id.eq(lecture_id)
                    & QuizAttempt::user_id.eq(pelaku.user_id)
                    & QuizAttempt::passed.eq(true),
            )
            .exists()
            .await
            .map_err(sistem)?;
        let pending_review = QuizAttempt::query()
            .filter(
                QuizAttempt::lecture_id.eq(lecture_id)
                    & QuizAttempt::user_id.eq(pelaku.user_id)
                    & QuizAttempt::status.eq(StatusPercobaan::Pending.as_str()),
            )
            .exists()
            .await
            .map_err(sistem)?;
        let best_score = QuizAttempt::query()
            .filter(QuizAttempt::lecture_id.eq(lecture_id) & QuizAttempt::user_id.eq(pelaku.user_id))
            .order_by(QuizAttempt::score.desc())
            .first()
            .await
            .map_err(sistem)?
            .map(|a| a.score);
        let percobaan_terakhir = QuizAttempt::query()
            .filter(QuizAttempt::lecture_id.eq(lecture_id) & QuizAttempt::user_id.eq(pelaku.user_id))
            .order_by(QuizAttempt::id.desc())
            .first()
            .await
            .map_err(sistem)?
            .map(|a| ringkas_percobaan(&a, &daftar_soal, quiz.show_answers));
        let essay_count = daftar_soal.iter().filter(|s| s.question_type == "essay").count() as i64;
        quiz_tampilan = Some(QuizTampilan {
            attempts_left: sisa_percobaan(quiz.max_attempts, used),
            quiz,
            daftar_soal,
            attempts_used: used,
            passed,
            best_score,
            pending_review,
            essay_count,
            percobaan_terakhir,
        });
    }
    Ok(TampilanItem {
        course,
        item,
        quiz: quiz_tampilan,
    })
}

#[derive(Clone, Debug)]
pub struct ReviewSoal {
    pub index: i64,
    pub correct: bool,
    pub correct_index: Option<i64>,
}

/// Ringkasan satu percobaan kuis tersimpan untuk halaman belajar: skor
/// percobaan terakhir, kunci per soal (bila `show_answers`), dan jawaban siswa
/// selaras indeks soal agar pratinjau bisa ditampilkan ulang setelah redirect.
#[derive(Clone, Debug)]
pub struct PercobaanRingkas {
    pub score: i64,
    pub passed: bool,
    pub correct: i64,
    pub total: i64,
    pub status: String,
    pub review: Vec<ReviewSoal>,
    pub answers: Vec<serde_json::Value>,
}

fn ringkas_percobaan(attempt: &QuizAttempt, daftar_soal: &[QuizQuestion], show_answers: bool) -> PercobaanRingkas {
    let mut esai_ke = 0usize;
    let mut benar = 0i64;
    let mut review = Vec::new();
    let mut answers = Vec::with_capacity(daftar_soal.len());
    for (i, soal) in daftar_soal.iter().enumerate() {
        let pilihan = attempt.answers.0.get(i).copied().unwrap_or(-1);
        if JenisSoalKuis::dari(&soal.question_type) == JenisSoalKuis::Essay {
            let teks = attempt.essay_answers.0.get(esai_ke).cloned().unwrap_or_default();
            esai_ke += 1;
            answers.push(if teks.is_empty() {
                serde_json::Value::Null
            } else {
                serde_json::json!(teks)
            });
            continue;
        }
        let cocok = pilihan >= 0 && Some(pilihan) == soal.answer_index;
        if cocok {
            benar += 1;
        }
        review.push(ReviewSoal {
            index: i as i64,
            correct: cocok,
            correct_index: if show_answers { soal.answer_index } else { None },
        });
        answers.push(if pilihan >= 0 {
            serde_json::json!(pilihan)
        } else {
            serde_json::Value::Null
        });
    }
    PercobaanRingkas {
        score: attempt.score,
        passed: attempt.passed,
        correct: benar,
        total: daftar_soal.len() as i64,
        status: attempt.status.clone(),
        review,
        answers,
    }
}

#[derive(Clone, Debug)]
pub struct HasilPercobaan {
    pub score: i64,
    pub passed: bool,
    pub correct: i64,
    pub total: i64,
    pub attempts_used: i64,
    pub attempts_left: i64,
    pub pending_review: bool,
    pub review: Vec<ReviewSoal>,
    pub progress_percent: i64,
    pub progress_done: i64,
    pub progress_total: i64,
}

pub async fn kerjakan_kuis(
    pelaku: &Pelaku,
    course_id: u64,
    lecture_id: u64,
    jawaban: Vec<JawabanKuis>,
) -> Hasil<HasilPercobaan> {
    if pelaku.admin {
        return Err(tidak_berizin(
            "Mode pratinjau hanya melihat — kuis hanya dapat dikerjakan siswa yang terdaftar",
        ));
    }
    let enr = ambil_enrollment_saya(pelaku.user_id, course_id).await?;
    let item = ambil_item(course_id, lecture_id).await?;
    let course = ambil_course(course_id).await?;
    let owner = course.mentor_id == pelaku.user_id;
    if course.status != "published" && course.status != "archived" && !owner {
        return Err(tidak_berizin("Course belum terbit"));
    }
    let Some((quiz, daftar_soal)) = ambil_kuis_item(lecture_id).await? else {
        return Err(tidak_ada("Lecture ini bukan kuis"));
    };
    if item.lecture_type != "quiz" {
        return Err(tidak_ada("Lecture ini bukan kuis"));
    }
    if daftar_soal.len() != jawaban.len() {
        return Err(tidak_valid("Jumlah jawaban tidak sesuai jumlah pertanyaan"));
    }
    let sudah_lulus = QuizAttempt::query()
        .filter(
            QuizAttempt::lecture_id.eq(lecture_id)
                & QuizAttempt::user_id.eq(pelaku.user_id)
                & QuizAttempt::passed.eq(true),
        )
        .exists()
        .await
        .map_err(sistem)?;
    let prior_count: i64 = QuizAttempt::query()
        .filter(QuizAttempt::lecture_id.eq(lecture_id) & QuizAttempt::user_id.eq(pelaku.user_id))
        .count()
        .await
        .map_err(sistem)? as i64;
    boleh_mencoba_baru(sudah_lulus, prior_count, quiz.max_attempts)?;

    let soal_domain: Vec<SoalKuis> = daftar_soal
        .iter()
        .map(|s| SoalKuis {
            jenis: JenisSoalKuis::dari(&s.question_type),
            answer_index: s.answer_index,
        })
        .collect();
    let hasil = nilai_kuis(&soal_domain, &jawaban, quiz.pass_score);
    let (mcq_answers, essay_answers) = pisahkan_jawaban(&jawaban);
    let answers_json = Json(mcq_answers);
    let essay_json = Json(essay_answers);
    create!(QuizAttempt {
        enrollment_id: enr.id,
        lecture_id,
        user_id: pelaku.user_id,
        answers: answers_json,
        essay_answers: essay_json,
        score: hasil.score,
        passed: hasil.passed,
        status: hasil.status.as_str(),
    })
    .await
    .map_err(sistem)?;

    let (progress_percent, progress_done, progress_total) = if hasil.passed {
        let report = tandai_selesai(pelaku.user_id, course_id, lecture_id).await?;
        (report.percent, report.done, report.total)
    } else {
        (enr.progress_percent, 0, 0)
    };
    let review: Vec<ReviewSoal> = daftar_soal
        .iter()
        .enumerate()
        .filter(|(_, s)| s.question_type != "essay")
        .map(|(i, s)| ReviewSoal {
            index: i as i64,
            correct: matches!(jawaban.get(i), Some(JawabanKuis::Mcq(p)) if Some(*p) == s.answer_index),
            correct_index: if quiz.show_answers { s.answer_index } else { None },
        })
        .collect();
    let used = prior_count + 1;
    Ok(HasilPercobaan {
        score: hasil.score,
        passed: hasil.passed,
        correct: hasil.correct,
        total: hasil.total,
        attempts_used: used,
        attempts_left: sisa_percobaan(quiz.max_attempts, used),
        pending_review: hasil.has_essay,
        review,
        progress_percent,
        progress_done,
        progress_total,
    })
}

// ---------------------------------------------------------------------------
// Penilaian kuis oleh mentor: esai menunggu, statistik, grade
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct EsaiSoal {
    pub prompt: String,
    pub answer: String,
}

#[derive(Clone, Debug)]
pub struct EsaiMenunggu {
    pub attempt_id: u64,
    pub course_id: u64,
    pub course_title: String,
    pub lecture_id: u64,
    pub lecture_title: String,
    pub user_id: u64,
    pub student_name: String,
    pub created_at: Timestamp,
    pub mcq_score: i64,
    pub essays: Vec<EsaiSoal>,
}

pub async fn daftar_esai_menunggu(pelaku: &Pelaku, course_id: u64) -> Hasil<Vec<EsaiMenunggu>> {
    let course = ambil_course(course_id).await?;
    pastikan_manager(&course, pelaku)?;
    let item_quiz: Vec<Lecture> = Lecture::query()
        .filter(Lecture::course_id.eq(course_id) & Lecture::lecture_type.eq("quiz"))
        .order_by(Lecture::order)
        .order_by(Lecture::id)
        .get()
        .await
        .map_err(sistem)?;
    let mut meta_by_item: HashMap<u64, (String, Vec<QuizQuestion>)> = HashMap::new();
    for item in &item_quiz {
        if let Some((_quiz, daftar_soal)) = ambil_kuis_item(item.id).await? {
            meta_by_item.insert(item.id, (item.title.clone(), daftar_soal));
        }
    }
    let item_ids: Vec<u64> = meta_by_item.keys().copied().collect();
    if item_ids.is_empty() {
        return Ok(Vec::new());
    }
    let daftar_pending: Vec<QuizAttempt> = QuizAttempt::query()
        .filter(QuizAttempt::lecture_id.is_in(item_ids) & QuizAttempt::status.eq(StatusPercobaan::Pending.as_str()))
        .order_by(QuizAttempt::created_at)
        .order_by(QuizAttempt::id)
        .get()
        .await
        .map_err(sistem)?;
    let user_ids: Vec<u64> = daftar_pending
        .iter()
        .map(|a| a.user_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let daftar_orang: Vec<User> = if user_ids.is_empty() {
        Vec::new()
    } else {
        User::query()
            .filter(User::id.is_in(user_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let nama_by_id: HashMap<u64, String> = daftar_orang.into_iter().map(|u| (u.id, u.name)).collect();
    let mut hasil = Vec::new();
    for attempt in daftar_pending {
        let Some((lecture_title, daftar_soal)) = meta_by_item.get(&attempt.lecture_id) else {
            continue;
        };
        let esai_soal: Vec<QuizQuestion> = daftar_soal
            .iter()
            .filter(|s| s.question_type == "essay")
            .cloned()
            .collect();
        let essays = esai_soal
            .iter()
            .enumerate()
            .map(|(i, s)| EsaiSoal {
                prompt: s.prompt.clone(),
                answer: attempt.essay_answers.0.get(i).cloned().unwrap_or_default(),
            })
            .collect();
        hasil.push(EsaiMenunggu {
            attempt_id: attempt.id,
            course_id: course.id,
            course_title: course.title.clone(),
            lecture_id: attempt.lecture_id,
            lecture_title: lecture_title.clone(),
            user_id: attempt.user_id,
            student_name: nama_by_id
                .get(&attempt.user_id)
                .cloned()
                .unwrap_or_else(|| "Siswa".to_owned()),
            created_at: attempt.created_at,
            mcq_score: attempt.score,
            essays,
        });
    }
    Ok(hasil)
}

#[derive(Clone, Debug)]
pub struct StatistikItemKuis {
    pub lecture_id: u64,
    pub title: String,
    pub pass_score: i64,
    pub attempts: i64,
    pub passed: i64,
    pub pass_rate: i64,
    pub avg_score: i64,
    pub pending_essays: i64,
}

#[derive(Clone, Debug)]
pub struct StatistikKursusKuis {
    pub course_id: u64,
    pub course_title: String,
    pub total_attempts: i64,
    pub total_passed: i64,
    pub overall_pass_rate: i64,
    pub avg_score: i64,
    pub items: Vec<StatistikItemKuis>,
}

pub async fn statistik_kuis(pelaku: &Pelaku, course_id: u64) -> Hasil<StatistikKursusKuis> {
    let course = ambil_course(course_id).await?;
    pastikan_manager(&course, pelaku)?;
    let item_quiz: Vec<Lecture> = Lecture::query()
        .filter(Lecture::course_id.eq(course_id) & Lecture::lecture_type.eq("quiz"))
        .order_by(Lecture::order)
        .order_by(Lecture::id)
        .get()
        .await
        .map_err(sistem)?;
    let item_ids: Vec<u64> = item_quiz.iter().map(|i| i.id).collect();
    let daftar_kuis: Vec<Quiz> = if item_ids.is_empty() {
        Vec::new()
    } else {
        Quiz::query()
            .filter(Quiz::lecture_id.is_in(item_ids.clone()))
            .get()
            .await
            .map_err(sistem)?
    };
    let kuis_by_item: HashMap<u64, Quiz> = daftar_kuis.into_iter().map(|q| (q.lecture_id, q)).collect();
    let daftar_percobaan: Vec<QuizAttempt> = if item_ids.is_empty() {
        Vec::new()
    } else {
        QuizAttempt::query()
            .filter(QuizAttempt::lecture_id.is_in(item_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let mut items: Vec<StatistikItemKuis> = Vec::new();
    let mut total_attempts: i64 = 0;
    let mut total_passed: i64 = 0;
    let mut score_sum: i64 = 0;
    for item in &item_quiz {
        let Some(quiz) = kuis_by_item.get(&item.id) else {
            continue;
        };
        let baris: Vec<(StatusPercobaan, bool, i64)> = daftar_percobaan
            .iter()
            .filter(|a| a.lecture_id == item.id)
            .map(|a| {
                (
                    StatusPercobaan::dari_str(&a.status).unwrap_or(StatusPercobaan::Auto),
                    a.passed,
                    a.score,
                )
            })
            .collect();
        let agg = statistik_koleksi(&baris);
        total_attempts += agg.attempts;
        total_passed += agg.passed;
        score_sum += agg.avg_score * agg.attempts;
        items.push(StatistikItemKuis {
            lecture_id: item.id,
            title: item.title.clone(),
            pass_score: quiz.pass_score,
            attempts: agg.attempts,
            passed: agg.passed,
            pass_rate: agg.pass_rate,
            avg_score: agg.avg_score,
            pending_essays: agg.pending,
        });
    }
    Ok(StatistikKursusKuis {
        course_id: course.id,
        course_title: course.title.clone(),
        total_attempts,
        total_passed,
        overall_pass_rate: if total_attempts == 0 {
            0
        } else {
            ((total_passed as f64 / total_attempts as f64) * 100.0).round() as i64
        },
        avg_score: if total_attempts == 0 {
            0
        } else {
            (score_sum as f64 / total_attempts as f64).round() as i64
        },
        items,
    })
}

#[derive(Clone, Debug)]
pub struct HasilNilaiEsai {
    pub status: String,
    pub score: i64,
    pub passed: bool,
}

pub async fn nilai_esai(
    pelaku: &Pelaku,
    course_id: u64,
    attempt_id: u64,
    score: i64,
    feedback: Option<String>,
) -> Hasil<HasilNilaiEsai> {
    let mut attempt = QuizAttempt::find(attempt_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Attempt tidak ditemukan"))?;
    let item = Lecture::find(attempt.lecture_id)
        .await
        .map_err(sistem)?
        .filter(|i| i.course_id == course_id && i.lecture_type == "quiz")
        .ok_or_else(|| tidak_ada("Attempt tidak ditemukan"))?;
    let course = ambil_course(course_id).await?;
    pastikan_manager(&course, pelaku)?;
    if attempt.status != StatusPercobaan::Pending.as_str() {
        return Err(tidak_valid("Attempt sudah dinilai"));
    }
    let Some((quiz, _soal)) = ambil_kuis_item(item.id).await? else {
        return Err(tidak_ada("Kuis tidak ditemukan"));
    };
    periksa_nilai_manual(score)?;
    let passed = lulus_dari_nilai_manual(score, quiz.pass_score);
    let status = StatusPercobaan::Graded.as_str().to_owned();
    let fb = feedback.clone();
    let oleh = Some(pelaku.user_id);
    let kapan = Some(sekarang());
    update!(attempt {
        score,
        passed,
        status: status.clone(),
        feedback: fb.clone(),
        graded_by: oleh,
        graded_at: kapan
    })
    .await
    .map_err(sistem)?;
    attempt.score = score;
    attempt.passed = passed;
    attempt.status = status;
    attempt.feedback = fb;
    attempt.graded_by = oleh;
    attempt.graded_at = kapan;
    if passed {
        tandai_baris_selesai(attempt.enrollment_id, attempt.lecture_id, course_id).await?;
        if let Ok(Some(enr)) = Enrollment::find(attempt.enrollment_id).await.map_err(sistem) {
            hitung_ulang_progres(&enr).await?;
        }
    }
    Ok(HasilNilaiEsai {
        status: StatusPercobaan::Graded.as_str().to_owned(),
        score,
        passed,
    })
}

// ---------------------------------------------------------------------------
// Tugas (assignment)
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct TugasBaru {
    pub title: String,
    pub instructions: String,
    pub jenis: JenisTugas,
    pub sub_section_id: Option<u64>,
    pub section_id: Option<u64>,
    pub is_preview: bool,
    pub due_at: Option<Timestamp>,
    pub max_score: i64,
    pub pass_score: i64,
    pub max_attempts: i64,
    pub show_answers: bool,
    pub questions: Vec<SoalTugas>,
}

#[derive(Clone, Debug, Default)]
pub struct TugasTambal {
    pub title: Option<String>,
    pub instructions: Option<String>,
    pub jenis: Option<JenisTugas>,
    pub sub_section_id: Option<Option<u64>>,
    pub section_id: Option<Option<u64>>,
    pub is_preview: Option<bool>,
    pub due_at: Option<Option<Timestamp>>,
    pub max_score: Option<i64>,
    pub pass_score: Option<i64>,
    pub max_attempts: Option<i64>,
    pub show_answers: Option<bool>,
    pub order: Option<i64>,
    pub questions: Option<Vec<SoalTugas>>,
}

#[derive(Clone, Debug)]
pub struct TugasLengkap {
    pub assignment: Assignment,
    pub questions: Vec<AssignmentQuestion>,
    pub submissions_count: i64,
}

async fn ambil_assignment(id: u64) -> Hasil<Assignment> {
    Assignment::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Tugas tidak ditemukan"))
}

async fn ambil_assignment_manager(pelaku: &Pelaku, id: u64) -> Hasil<(Assignment, Course)> {
    let assignment = ambil_assignment(id).await?;
    let course = ambil_course(assignment.course_id).await?;
    pastikan_manager(&course, pelaku)?;
    Ok((assignment, course))
}

fn soal_domain_dari(q: &AssignmentQuestion) -> SoalTugas {
    SoalTugas {
        prompt: q.prompt.clone(),
        options: q.options.as_ref().map(|o| o.0.clone()).unwrap_or_default(),
        correct_index: q.correct_index,
        is_multi: q.is_multi,
        correct_indexes: q.correct_indexes.as_ref().map(|c| c.0.clone()).unwrap_or_default(),
    }
}

async fn daftar_soal_per_tugas(assignment_ids: &[u64]) -> Hasil<HashMap<u64, Vec<AssignmentQuestion>>> {
    let mut peta: HashMap<u64, Vec<AssignmentQuestion>> = HashMap::new();
    if assignment_ids.is_empty() {
        return Ok(peta);
    }
    let rows = AssignmentQuestion::query()
        .filter(AssignmentQuestion::assignment_id.is_in(assignment_ids.to_vec()))
        .order_by(AssignmentQuestion::assignment_id)
        .order_by(AssignmentQuestion::order)
        .order_by(AssignmentQuestion::id)
        .get()
        .await
        .map_err(sistem)?;
    for row in rows {
        peta.entry(row.assignment_id).or_default().push(row);
    }
    Ok(peta)
}

async fn pastikan_penempatan(course_id: u64, sub_section_id: Option<u64>, section_id: Option<u64>) -> Hasil<()> {
    if let Some(sub_id) = sub_section_id {
        let ada = SubSection::query()
            .filter(SubSection::id.eq(sub_id) & SubSection::course_id.eq(course_id))
            .exists()
            .await
            .map_err(sistem)?;
        if !ada {
            return Err(tidak_valid("Sub-bab tidak ditemukan di course ini"));
        }
    }
    if let Some(section_id) = section_id {
        let ada = Section::query()
            .filter(Section::id.eq(section_id) & Section::course_id.eq(course_id))
            .exists()
            .await
            .map_err(sistem)?;
        if !ada {
            return Err(tidak_valid("Bab tidak ditemukan di course ini"));
        }
    }
    Ok(())
}

async fn ganti_soal_tugas(assignment_id: u64, soal: &[SoalTugas]) -> Hasil<()> {
    AssignmentQuestion::query()
        .filter(AssignmentQuestion::assignment_id.eq(assignment_id))
        .delete()
        .await
        .map_err(sistem)?;
    for (i, s) in soal.iter().enumerate() {
        let options = Json(s.options.clone());
        let correct_indexes = Json(s.correct_indexes.clone());
        let options_opt = Some(options);
        let correct_indexes_opt = if s.is_multi { Some(correct_indexes) } else { None };
        create!(AssignmentQuestion {
            assignment_id,
            prompt: s.prompt.trim(),
            options: options_opt,
            correct_index: s.correct_index,
            is_multi: s.is_multi,
            correct_indexes: correct_indexes_opt,
            order: i as i64,
        })
        .await
        .map_err(sistem)?;
    }
    Ok(())
}

fn bangun_tugas_lengkap(
    assignment: Assignment,
    mut peta_soal: HashMap<u64, Vec<AssignmentQuestion>>,
    hitung_kumpul: &HashMap<u64, i64>,
) -> TugasLengkap {
    let questions = peta_soal.remove(&assignment.id).unwrap_or_default();
    let submissions_count = hitung_kumpul.get(&assignment.id).copied().unwrap_or(0);
    TugasLengkap {
        assignment,
        questions,
        submissions_count,
    }
}

pub async fn buat_tugas(pelaku: &Pelaku, course_id: u64, input: TugasBaru) -> Hasil<TugasLengkap> {
    let course = ambil_course(course_id).await?;
    pastikan_manager(&course, pelaku)?;
    periksa_tugas_baru(
        input.jenis,
        &input.questions,
        input.max_score,
        input.pass_score,
        input.max_attempts,
    )?;
    pastikan_penempatan(course_id, input.sub_section_id, input.section_id).await?;
    let created = create!(Assignment {
        course_id,
        mentor_id: course.mentor_id,
        sub_section_id: input.sub_section_id,
        section_id: input.section_id,
        title: input.title.trim(),
        instructions: input.instructions,
        assignment_type: input.jenis.as_str(),
        is_preview: input.is_preview,
        due_at: input.due_at,
        max_score: input.max_score,
        pass_score: input.pass_score,
        max_attempts: input.max_attempts,
        show_answers: input.show_answers && input.jenis == JenisTugas::Mcq,
    })
    .await
    .map_err(sistem)?;
    if input.jenis == JenisTugas::Mcq {
        ganti_soal_tugas(created.id, &input.questions).await?;
    }
    let peta = daftar_soal_per_tugas(&[created.id]).await?;
    Ok(bangun_tugas_lengkap(created, peta, &HashMap::new()))
}

pub async fn ubah_tugas(pelaku: &Pelaku, assignment_id: u64, tambal: TugasTambal) -> Hasil<TugasLengkap> {
    let (mut assignment, course) = ambil_assignment_manager(pelaku, assignment_id).await?;
    let jenis_sekarang = JenisTugas::dari_str(&assignment.assignment_type).unwrap_or_default();
    let jenis_hasil = tambal.jenis.unwrap_or(jenis_sekarang);
    let peta_lama = daftar_soal_per_tugas(&[assignment_id]).await?;
    let soal_lama: Vec<SoalTugas> = peta_lama
        .get(&assignment_id)
        .map(|rows| rows.iter().map(soal_domain_dari).collect())
        .unwrap_or_default();
    let soal_hasil: Vec<SoalTugas> = tambal.questions.clone().unwrap_or_else(|| soal_lama.clone());
    let max_hasil = tambal.max_score.unwrap_or(assignment.max_score);
    let pass_hasil = tambal.pass_score.unwrap_or(assignment.pass_score);
    let attempts_hasil = tambal.max_attempts.unwrap_or(assignment.max_attempts);
    periksa_tugas_baru(jenis_hasil, &soal_hasil, max_hasil, pass_hasil, attempts_hasil)?;
    let sub_hasil = tambal.sub_section_id.unwrap_or(assignment.sub_section_id);
    let section_hasil = tambal.section_id.unwrap_or(assignment.section_id);
    pastikan_penempatan(course.id, sub_hasil, section_hasil).await?;

    let title_baru = tambal
        .title
        .as_ref()
        .map(|t| t.trim().to_owned())
        .unwrap_or_else(|| assignment.title.clone());
    let instructions_baru = tambal
        .instructions
        .clone()
        .unwrap_or_else(|| assignment.instructions.clone());
    let assignment_type_baru = tambal
        .jenis
        .map(|j| j.as_str().to_owned())
        .unwrap_or_else(|| assignment.assignment_type.clone());
    let sub_section_id_baru = if tambal.sub_section_id.is_some() {
        sub_hasil
    } else {
        assignment.sub_section_id
    };
    let section_id_baru = if tambal.section_id.is_some() {
        section_hasil
    } else {
        assignment.section_id
    };
    let is_preview_baru = tambal.is_preview.unwrap_or(assignment.is_preview);
    let due_at_baru = tambal.due_at.unwrap_or(assignment.due_at);
    let max_score_baru = tambal.max_score.unwrap_or(assignment.max_score);
    let pass_score_baru = tambal.pass_score.unwrap_or(assignment.pass_score);
    let max_attempts_baru = tambal.max_attempts.unwrap_or(assignment.max_attempts);
    let show_answers_baru = tambal.show_answers.unwrap_or(assignment.show_answers);
    let order_baru = tambal.order.unwrap_or(assignment.order);
    update!(assignment {
        title: title_baru.clone(),
        instructions: instructions_baru.clone(),
        assignment_type: assignment_type_baru.clone(),
        sub_section_id: sub_section_id_baru,
        section_id: section_id_baru,
        is_preview: is_preview_baru,
        due_at: due_at_baru,
        max_score: max_score_baru,
        pass_score: pass_score_baru,
        max_attempts: max_attempts_baru,
        show_answers: show_answers_baru,
        order: order_baru
    })
    .await
    .map_err(sistem)?;
    assignment.title = title_baru;
    assignment.instructions = instructions_baru;
    assignment.assignment_type = assignment_type_baru;
    assignment.sub_section_id = sub_section_id_baru;
    assignment.section_id = section_id_baru;
    assignment.is_preview = is_preview_baru;
    assignment.due_at = due_at_baru;
    assignment.max_score = max_score_baru;
    assignment.pass_score = pass_score_baru;
    assignment.max_attempts = max_attempts_baru;
    assignment.show_answers = show_answers_baru;
    assignment.order = order_baru;
    if tambal.questions.is_some() {
        ganti_soal_tugas(assignment_id, &soal_hasil).await?;
    }
    let jumlah_kumpul: i64 = AssignmentSubmission::query()
        .filter(AssignmentSubmission::assignment_id.eq(assignment_id))
        .count()
        .await
        .map_err(sistem)? as i64;
    let peta = daftar_soal_per_tugas(&[assignment_id]).await?;
    let mut hitung = HashMap::new();
    hitung.insert(assignment_id, jumlah_kumpul);
    Ok(bangun_tugas_lengkap(assignment, peta, &hitung))
}

pub async fn hapus_tugas(pelaku: &Pelaku, assignment_id: u64) -> Hasil<()> {
    let (assignment, _course) = ambil_assignment_manager(pelaku, assignment_id).await?;
    assignment.delete().await.map_err(sistem)
}

/// API publik katalog lewat kontrak kernel `PenyediaEnrollment`: ringkasan
/// pendaftaran seorang pengguna pada satu kursus (tanpa error 403 bila belum
/// terdaftar).
pub async fn ringkasan_enrollment(user_id: u64, course_id: u64) -> Hasil<Option<RingkasanEnrollment>> {
    let hasil = Enrollment::query()
        .filter(Enrollment::user_id.eq(user_id) & Enrollment::course_id.eq(course_id))
        .first()
        .await
        .map_err(sistem)?;
    Ok(hasil.map(|e| RingkasanEnrollment {
        id: e.id,
        course_id: e.course_id,
        progress_percent: e.progress_percent,
    }))
}

/// API publik katalog lewat kontrak kernel `PemeriksaTugasKursus`: hitungan
/// tugas satu kursus untuk checklist kelengkapan (esai dan MCQ bermuatan soal).
pub async fn hitung_tugas_kursus(course_id: u64) -> Hasil<HitunganTugas> {
    let daftar = Assignment::query()
        .filter(Assignment::course_id.eq(course_id))
        .get()
        .await
        .map_err(sistem)?;
    let mcq_ids: Vec<u64> = daftar
        .iter()
        .filter(|a| JenisTugas::dari_str(&a.assignment_type) == Some(JenisTugas::Mcq))
        .map(|a| a.id)
        .collect();
    let peta_soal = daftar_soal_per_tugas(&mcq_ids).await?;
    let mut hasil = HitunganTugas::default();
    for tugas in &daftar {
        match JenisTugas::dari_str(&tugas.assignment_type) {
            Some(JenisTugas::Essay) => hasil.esai += 1,
            Some(JenisTugas::Mcq) if peta_soal.get(&tugas.id).is_some_and(|soal| !soal.is_empty()) => {
                hasil.mcq_bermuat += 1;
            }
            _ => {}
        }
    }
    Ok(hasil)
}

/// API publik katalog lewat kontrak kernel `PemeriksaTugasKursus`: salin tugas
/// beserta soalnya ke kursus baru, memetakan penempatan bab/sub-bab ke id hasil
/// salinan kurikulum. Pengumpulan siswa tidak ikut disalin.
pub async fn salin_tugas_kursus(asal: u64, tujuan: u64, peta: &PetaKurikulum) -> Hasil<()> {
    let course_tujuan = ambil_course(tujuan).await?;
    let daftar = Assignment::query()
        .filter(Assignment::course_id.eq(asal))
        .order_by(Assignment::order)
        .order_by(Assignment::id)
        .get()
        .await
        .map_err(sistem)?;
    let ids: Vec<u64> = daftar.iter().map(|a| a.id).collect();
    let peta_soal = daftar_soal_per_tugas(&ids).await?;
    for tugas in daftar {
        let section_id = tugas.section_id.and_then(|id| peta.section_baru(id));
        let sub_section_id = tugas.sub_section_id.and_then(|id| peta.sub_section_baru(id));
        let baru = create!(Assignment {
            course_id: tujuan,
            mentor_id: course_tujuan.mentor_id,
            sub_section_id,
            section_id,
            order: tugas.order,
            title: tugas.title.clone(),
            instructions: tugas.instructions.clone(),
            assignment_type: tugas.assignment_type.clone(),
            is_preview: tugas.is_preview,
            due_at: tugas.due_at,
            max_score: tugas.max_score,
            pass_score: tugas.pass_score,
            max_attempts: tugas.max_attempts,
            show_answers: tugas.show_answers,
        })
        .await
        .map_err(sistem)?;
        for soal in peta_soal.get(&tugas.id).into_iter().flatten() {
            create!(AssignmentQuestion {
                assignment_id: baru.id,
                prompt: soal.prompt.clone(),
                options: soal.options.clone(),
                correct_index: soal.correct_index,
                is_multi: soal.is_multi,
                correct_indexes: soal.correct_indexes.clone(),
                order: soal.order,
            })
            .await
            .map_err(sistem)?;
        }
    }
    Ok(())
}

pub async fn daftar_tugas_mentor(pelaku: &Pelaku, course_id: u64) -> Hasil<Vec<TugasLengkap>> {
    let course = ambil_course(course_id).await?;
    pastikan_manager(&course, pelaku)?;
    let rows = Assignment::query()
        .filter(Assignment::course_id.eq(course_id))
        .order_by(Assignment::created_at)
        .order_by(Assignment::id)
        .get()
        .await
        .map_err(sistem)?;
    let ids: Vec<u64> = rows.iter().map(|a| a.id).collect();
    let peta_soal = daftar_soal_per_tugas(&ids).await?;
    let daftar_kumpul: Vec<AssignmentSubmission> = if ids.is_empty() {
        Vec::new()
    } else {
        AssignmentSubmission::query()
            .filter(AssignmentSubmission::assignment_id.is_in(ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let mut hitung: HashMap<u64, i64> = HashMap::new();
    for kumpul in &daftar_kumpul {
        *hitung.entry(kumpul.assignment_id).or_default() += 1;
    }
    Ok(rows
        .into_iter()
        .map(|a| bangun_tugas_lengkap(a, peta_soal.clone(), &hitung))
        .collect())
}

#[derive(Clone, Debug)]
pub struct PengumpulanMentor {
    pub submission: AssignmentSubmission,
    pub student_name: String,
    pub student_email: String,
}

#[derive(Clone, Debug)]
pub struct DaftarPengumpulan {
    pub assignment: Assignment,
    pub rows: Vec<PengumpulanMentor>,
}

async fn nama_peserta(user_ids: &[u64]) -> Hasil<HashMap<u64, User>> {
    if user_ids.is_empty() {
        return Ok(HashMap::new());
    }
    let unik: Vec<u64> = user_ids.iter().copied().collect::<HashSet<_>>().into_iter().collect();
    let rows = User::query().filter(User::id.is_in(unik)).get().await.map_err(sistem)?;
    Ok(rows.into_iter().map(|u| (u.id, u)).collect())
}

pub async fn daftar_pengumpulan(pelaku: &Pelaku, assignment_id: u64) -> Hasil<DaftarPengumpulan> {
    let (assignment, _course) = ambil_assignment_manager(pelaku, assignment_id).await?;
    let subs = AssignmentSubmission::query()
        .filter(AssignmentSubmission::assignment_id.eq(assignment_id))
        .order_by(AssignmentSubmission::updated_at.desc())
        .order_by(AssignmentSubmission::id.desc())
        .get()
        .await
        .map_err(sistem)?;
    let peta_orang = nama_peserta(&subs.iter().map(|s| s.student_id).collect::<Vec<_>>()).await?;
    let rows = subs
        .into_iter()
        .map(|s| {
            let orang = peta_orang.get(&s.student_id);
            PengumpulanMentor {
                student_name: orang.map(|u| u.name.clone()).unwrap_or_else(|| "Siswa".to_owned()),
                student_email: orang.map(|u| u.email.clone()).unwrap_or_default(),
                submission: s,
            }
        })
        .collect();
    Ok(DaftarPengumpulan { assignment, rows })
}

#[derive(Clone, Debug)]
pub struct NilaiPengumpulanMasuk {
    pub score: i64,
    pub feedback: Option<String>,
}

#[derive(Clone, Debug)]
pub struct HasilNilaiPengumpulan {
    pub assignment: Assignment,
    pub submission: AssignmentSubmission,
    pub student_name: String,
    pub student_email: String,
}

pub async fn nilai_pengumpulan(
    pelaku: &Pelaku,
    submission_id: u64,
    input: NilaiPengumpulanMasuk,
) -> Hasil<HasilNilaiPengumpulan> {
    let mut sub = AssignmentSubmission::find(submission_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Pengumpulan tidak ditemukan"))?;
    let assignment = ambil_assignment(sub.assignment_id).await?;
    let course = ambil_course(assignment.course_id).await?;
    pastikan_manager(&course, pelaku)?;
    periksa_nilai_tugas(input.score, assignment.max_score)?;
    let score = Some(input.score);
    let feedback = input.feedback.clone().unwrap_or_default();
    let status = "graded".to_owned();
    let graded_by = Some(pelaku.user_id);
    let graded_at = Some(sekarang());
    let passed = input.score >= assignment.pass_score;
    update!(sub {
        score,
        feedback: feedback.clone(),
        status: status.clone(),
        graded_by,
        graded_at,
        passed
    })
    .await
    .map_err(sistem)?;
    sub.score = score;
    sub.feedback = feedback;
    sub.status = status;
    sub.graded_by = graded_by;
    sub.graded_at = graded_at;
    sub.passed = passed;
    if let Some(enr) = ambil_enrollment_opsi(sub.student_id, assignment.course_id).await? {
        hitung_ulang_progres(&enr).await?;
    }
    let orang = User::find(sub.student_id).await.map_err(sistem)?;
    Ok(HasilNilaiPengumpulan {
        student_name: orang
            .as_ref()
            .map(|u| u.name.clone())
            .unwrap_or_else(|| "Siswa".to_owned()),
        student_email: orang.map(|u| u.email).unwrap_or_default(),
        assignment,
        submission: sub,
    })
}

#[derive(Clone, Debug)]
pub struct ReviewTugas {
    pub index: i64,
    pub correct: bool,
    pub correct_index: Option<i64>,
    pub answer_indexes: Option<Vec<i64>>,
}

#[derive(Clone, Debug)]
pub struct DetailMcqPengumpulan {
    pub attempts_used: i64,
    pub attempts_left: i64,
    pub passed: bool,
    pub correct: i64,
    pub total: i64,
    pub review: Vec<ReviewTugas>,
}

fn jawaban_tugas_dari_value(value: &serde_json::Value) -> Option<JawabanTugas> {
    if let Some(i) = value.as_i64() {
        return Some(JawabanTugas::Tunggal(i));
    }
    let arr = value.as_array()?;
    let mut hasil = Vec::new();
    for item in arr {
        hasil.push(item.as_i64()?);
    }
    Some(JawabanTugas::Jamak(hasil))
}

fn bangun_detail_mcq(assignment: &Assignment, soal: &[SoalTugas], sub: &AssignmentSubmission) -> DetailMcqPengumpulan {
    let jawaban_tersimpan: Vec<JawabanTugas> = sub.answers.0.iter().filter_map(jawaban_tugas_dari_value).collect();
    let mut correct_stored = 0i64;
    let review: Vec<ReviewTugas> = soal
        .iter()
        .enumerate()
        .map(|(i, s)| {
            let correct = cocokkan_jawaban(s, jawaban_tersimpan.get(i));
            if correct {
                correct_stored += 1;
            }
            ReviewTugas {
                index: i as i64,
                correct,
                correct_index: if assignment.show_answers { s.correct_index } else { None },
                answer_indexes: if assignment.show_answers && s.is_multi {
                    let unik: Vec<i64> = s
                        .correct_indexes
                        .iter()
                        .copied()
                        .collect::<HashSet<_>>()
                        .into_iter()
                        .collect();
                    Some(unik)
                } else {
                    None
                },
            }
        })
        .collect();
    let correct = if sub.total_questions > 0 {
        sub.correct_count
    } else {
        correct_stored
    };
    let total = if sub.total_questions > 0 {
        sub.total_questions
    } else {
        soal.len() as i64
    };
    let attempts_used = if sub.attempts_used > 0 { sub.attempts_used } else { 1 };
    DetailMcqPengumpulan {
        attempts_used,
        attempts_left: sisa_percobaan_tugas(assignment.max_attempts, attempts_used),
        passed: sub.passed,
        correct,
        total,
        review,
    }
}

#[derive(Clone, Debug)]
pub struct TugasSiswa {
    pub assignment: Assignment,
    pub questions: Vec<AssignmentQuestion>,
    pub my_submission: Option<AssignmentSubmission>,
    pub mcq_detail: Option<DetailMcqPengumpulan>,
}

pub async fn daftar_tugas_siswa(pelaku: &Pelaku, course_id: u64) -> Hasil<Vec<TugasSiswa>> {
    let course = ambil_course(course_id).await?;
    pastikan_pembaca(&course, pelaku).await?;
    let rows = Assignment::query()
        .filter(
            Assignment::course_id.eq(course_id)
                & (Assignment::sub_section_id.is_not_null() | Assignment::section_id.is_not_null()),
        )
        .order_by(Assignment::created_at)
        .order_by(Assignment::id)
        .get()
        .await
        .map_err(sistem)?;
    let ids: Vec<u64> = rows.iter().map(|a| a.id).collect();
    let peta_soal = daftar_soal_per_tugas(&ids).await?;
    let daftar_kumpul_saya: Vec<AssignmentSubmission> = if ids.is_empty() {
        Vec::new()
    } else {
        AssignmentSubmission::query()
            .filter(
                AssignmentSubmission::assignment_id.is_in(ids) & AssignmentSubmission::student_id.eq(pelaku.user_id),
            )
            .get()
            .await
            .map_err(sistem)?
    };
    let kumpul_by_tugas: HashMap<u64, AssignmentSubmission> =
        daftar_kumpul_saya.into_iter().map(|s| (s.assignment_id, s)).collect();
    let mut hasil = Vec::new();
    for assignment in rows {
        let questions = peta_soal.get(&assignment.id).cloned().unwrap_or_default();
        let my_submission = kumpul_by_tugas.get(&assignment.id).cloned();
        let mcq_detail = match (&my_submission, assignment.assignment_type.as_str()) {
            (Some(sub), "mcq") => {
                let soal_domain: Vec<SoalTugas> = questions.iter().map(soal_domain_dari).collect();
                Some(bangun_detail_mcq(&assignment, &soal_domain, sub))
            }
            _ => None,
        };
        hasil.push(TugasSiswa {
            assignment,
            questions,
            my_submission,
            mcq_detail,
        });
    }
    Ok(hasil)
}

#[derive(Clone, Debug)]
pub struct PengumpulanBaru {
    pub text: Option<String>,
    pub file_key: Option<String>,
    pub file_name: Option<String>,
    pub answers: Vec<serde_json::Value>,
}

#[derive(Clone, Debug)]
pub struct HasilPengumpulanSiswa {
    pub assignment: Assignment,
    pub questions: Vec<AssignmentQuestion>,
    pub submission: AssignmentSubmission,
    pub mcq_detail: Option<DetailMcqPengumpulan>,
}

fn jawaban_tugas_dari_input(value: &serde_json::Value) -> Hasil<JawabanTugas> {
    jawaban_tugas_dari_value(value).ok_or_else(|| tidak_valid("Format jawaban tidak valid"))
}

pub async fn kumpul_tugas(pelaku: &Pelaku, assignment_id: u64, input: PengumpulanBaru) -> Hasil<HasilPengumpulanSiswa> {
    if let Some(key) = &input.file_key {
        if !kunci_lampiran_valid(key) {
            return Err(tidak_valid("Key lampiran tidak valid"));
        }
        if input.file_name.as_deref().is_none_or(|n| n.trim().is_empty()) {
            return Err(tidak_valid("Nama file wajib disertakan"));
        }
    }
    let assignment = ambil_assignment(assignment_id).await?;
    if !sudah_ditempatkan(assignment.sub_section_id, assignment.section_id) {
        return Err(tidak_ada("Tugas belum dipasang ke modul"));
    }
    if !pelaku.admin {
        ambil_enrollment_saya(pelaku.user_id, assignment.course_id).await?;
    }
    let existing = AssignmentSubmission::query()
        .filter(
            AssignmentSubmission::assignment_id.eq(assignment_id) & AssignmentSubmission::student_id.eq(pelaku.user_id),
        )
        .first()
        .await
        .map_err(sistem)?;
    let peta_soal = daftar_soal_per_tugas(&[assignment_id]).await?;
    let questions = peta_soal.get(&assignment_id).cloned().unwrap_or_default();
    let soal_domain: Vec<SoalTugas> = questions.iter().map(soal_domain_dari).collect();

    if assignment.assignment_type == "mcq" {
        let jawaban: Vec<JawabanTugas> = input
            .answers
            .iter()
            .map(jawaban_tugas_dari_input)
            .collect::<Hasil<Vec<_>>>()?;
        let prior_attempts = existing
            .as_ref()
            .map(|s| if s.attempts_used > 0 { s.attempts_used } else { 1 })
            .unwrap_or(0);
        let already_passed = existing
            .as_ref()
            .is_some_and(|s| s.passed || (s.status == "graded" && s.score.unwrap_or(0) >= assignment.pass_score));
        boleh_kumpul_ulang_mcq(already_passed, prior_attempts, assignment.max_attempts)?;
        if jawaban.len() < soal_domain.len() {
            return Err(tidak_valid("Jawab semua soal pilihan ganda"));
        }
        let hasil: HasilTugasMcq = nilai_tugas_mcq(&soal_domain, &jawaban, assignment.max_score, assignment.pass_score);
        let attempts_used = prior_attempts + 1;
        let feedback = format!("Benar {} dari {} soal.", hasil.correct, hasil.total);
        let answers_json = Json(input.answers.clone());
        let now = sekarang();
        let saved = match existing {
            Some(mut s) => {
                let text_baru = String::new();
                let answers_simpan = Json(input.answers.clone());
                let status_baru = "graded".to_owned();
                let score_baru = Some(hasil.score);
                let fb_baru = feedback.clone();
                let graded_at_baru = Some(now);
                update!(s {
                    text: text_baru.clone(),
                    file_key: None::<String>,
                    file_name: None::<String>,
                    answers: answers_simpan.clone(),
                    status: status_baru.clone(),
                    score: score_baru,
                    attempts_used,
                    passed: hasil.passed,
                    correct_count: hasil.correct,
                    total_questions: hasil.total,
                    feedback: fb_baru.clone(),
                    graded_at: graded_at_baru
                })
                .await
                .map_err(sistem)?;
                s.text = text_baru;
                s.file_key = None;
                s.file_name = None;
                s.answers = answers_simpan;
                s.status = status_baru;
                s.score = score_baru;
                s.attempts_used = attempts_used;
                s.passed = hasil.passed;
                s.correct_count = hasil.correct;
                s.total_questions = hasil.total;
                s.feedback = fb_baru;
                s.graded_at = graded_at_baru;
                s
            }
            None => create!(AssignmentSubmission {
                assignment_id,
                course_id: assignment.course_id,
                student_id: pelaku.user_id,
                text: String::new(),
                answers: answers_json,
                status: "graded",
                score: hasil.score,
                attempts_used,
                passed: hasil.passed,
                correct_count: hasil.correct,
                total_questions: hasil.total,
                feedback,
                graded_at: now,
            })
            .await
            .map_err(sistem)?,
        };
        if let Some(enr) = ambil_enrollment_opsi(pelaku.user_id, assignment.course_id).await? {
            hitung_ulang_progres(&enr).await?;
        }
        let mcq_detail = bangun_detail_mcq(&assignment, &soal_domain, &saved);
        return Ok(HasilPengumpulanSiswa {
            assignment,
            questions,
            submission: saved,
            mcq_detail: Some(mcq_detail),
        });
    }

    boleh_kumpul_ulang_esai(existing.as_ref().is_some_and(|s| s.status == "graded"))?;
    let text = input.text.clone().unwrap_or_default().trim().to_owned();
    let file_key = input.file_key.clone();
    let file_name = input.file_name.clone();
    if text.is_empty() && file_key.is_none() {
        return Err(tidak_valid("Isi jawaban atau lampirkan file"));
    }
    let saved = match existing {
        Some(mut s) => {
            let answers_simpan = Json(Vec::new());
            update!(s {
                text: text.clone(),
                file_key: file_key.clone(),
                file_name: file_name.clone(),
                answers: answers_simpan.clone()
            })
            .await
            .map_err(sistem)?;
            s.text = text.clone();
            s.file_key = file_key.clone();
            s.file_name = file_name.clone();
            s.answers = answers_simpan;
            s
        }
        None => create!(AssignmentSubmission {
            assignment_id,
            course_id: assignment.course_id,
            student_id: pelaku.user_id,
            text,
            file_key,
            file_name,
            answers: Json(Vec::new()),
        })
        .await
        .map_err(sistem)?,
    };
    Ok(HasilPengumpulanSiswa {
        assignment,
        questions,
        submission: saved,
        mcq_detail: None,
    })
}

#[derive(Clone, Debug)]
pub struct BarisNilai {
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

pub async fn daftar_nilai_saya(user_id: u64) -> Hasil<Vec<BarisNilai>> {
    let daftar_percobaan: Vec<QuizAttempt> = QuizAttempt::query()
        .filter(QuizAttempt::user_id.eq(user_id))
        .order_by(QuizAttempt::created_at.desc())
        .order_by(QuizAttempt::id.desc())
        .limit(200)
        .get()
        .await
        .map_err(sistem)?;
    let daftar_kumpul: Vec<AssignmentSubmission> = AssignmentSubmission::query()
        .filter(AssignmentSubmission::student_id.eq(user_id))
        .order_by(AssignmentSubmission::updated_at.desc())
        .order_by(AssignmentSubmission::id.desc())
        .limit(200)
        .get()
        .await
        .map_err(sistem)?;
    let lecture_ids: Vec<u64> = daftar_percobaan
        .iter()
        .map(|a| a.lecture_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let daftar_item_nilai: Vec<Lecture> = if lecture_ids.is_empty() {
        Vec::new()
    } else {
        Lecture::query()
            .filter(Lecture::id.is_in(lecture_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let item_by_id: HashMap<u64, Lecture> = daftar_item_nilai.into_iter().map(|i| (i.id, i)).collect();
    let mut course_id_set: HashSet<u64> = HashSet::new();
    for s in &daftar_kumpul {
        course_id_set.insert(s.course_id);
    }
    for item in item_by_id.values() {
        course_id_set.insert(item.course_id);
    }
    let course_ids: Vec<u64> = course_id_set.into_iter().collect();
    let daftar_course_nilai: Vec<Course> = if course_ids.is_empty() {
        Vec::new()
    } else {
        Course::query()
            .filter(Course::id.is_in(course_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let judul_by_id: HashMap<u64, String> = daftar_course_nilai.into_iter().map(|c| (c.id, c.title)).collect();
    let assignment_ids: Vec<u64> = daftar_kumpul
        .iter()
        .map(|s| s.assignment_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let daftar_tugas_nilai: Vec<Assignment> = if assignment_ids.is_empty() {
        Vec::new()
    } else {
        Assignment::query()
            .filter(Assignment::id.is_in(assignment_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let tugas_by_id: HashMap<u64, Assignment> = daftar_tugas_nilai.into_iter().map(|t| (t.id, t)).collect();

    let mut hasil: Vec<BarisNilai> = Vec::new();
    for attempt in &daftar_percobaan {
        let Some(item) = item_by_id.get(&attempt.lecture_id) else {
            continue;
        };
        hasil.push(BarisNilai {
            kind: "quiz".to_owned(),
            course_id: item.course_id,
            course_title: judul_by_id
                .get(&item.course_id)
                .cloned()
                .unwrap_or_else(|| "Kursus".to_owned()),
            title: item.title.clone(),
            submitted_at: Some(attempt.created_at),
            status: attempt.status.clone(),
            score: Some(attempt.score),
            max_score: 100,
            passed: Some(attempt.passed),
            feedback: attempt.feedback.clone().filter(|f| !f.is_empty()),
        });
    }
    for kumpul in &daftar_kumpul {
        let Some(tugas) = tugas_by_id.get(&kumpul.assignment_id) else {
            continue;
        };
        hasil.push(BarisNilai {
            kind: "assignment".to_owned(),
            course_id: kumpul.course_id,
            course_title: judul_by_id
                .get(&kumpul.course_id)
                .cloned()
                .unwrap_or_else(|| "Kursus".to_owned()),
            title: tugas.title.clone(),
            submitted_at: Some(kumpul.created_at),
            status: kumpul.status.clone(),
            score: kumpul.score,
            max_score: tugas.max_score,
            passed: None,
            feedback: if kumpul.feedback.is_empty() {
                None
            } else {
                Some(kumpul.feedback.clone())
            },
        });
    }
    Ok(hasil)
}

// ---------------------------------------------------------------------------
// Catatan pribadi
// ---------------------------------------------------------------------------

async fn pastikan_akses_catatan(user_id: u64, course_id: u64, lecture_id: u64) -> Hasil<()> {
    ambil_enrollment_saya(user_id, course_id).await?;
    ambil_item(course_id, lecture_id).await?;
    Ok(())
}

pub async fn ambil_catatan_saya(user_id: u64, course_id: u64, lecture_id: u64) -> Hasil<Option<Note>> {
    pastikan_akses_catatan(user_id, course_id, lecture_id).await?;
    Note::query()
        .filter(Note::user_id.eq(user_id) & Note::course_id.eq(course_id) & Note::lecture_id.eq(lecture_id))
        .first()
        .await
        .map_err(sistem)
}

pub async fn simpan_catatan(user_id: u64, course_id: u64, lecture_id: u64, body: &str) -> Hasil<Note> {
    let bersih = normalisasi_isi_catatan(body)?;
    pastikan_akses_catatan(user_id, course_id, lecture_id).await?;
    let existing = Note::query()
        .filter(Note::user_id.eq(user_id) & Note::course_id.eq(course_id) & Note::lecture_id.eq(lecture_id))
        .first()
        .await
        .map_err(sistem)?;
    match existing {
        Some(mut note) => {
            update!(note { body: bersih.clone() }).await.map_err(sistem)?;
            note.body = bersih.clone();
            Ok(note)
        }
        None => create!(Note {
            user_id,
            course_id,
            lecture_id,
            body: bersih,
        })
        .await
        .map_err(sistem),
    }
}

pub async fn daftar_catatan_kursus(user_id: u64, course_id: u64) -> Hasil<Vec<Note>> {
    ambil_enrollment_saya(user_id, course_id).await?;
    Note::query()
        .filter(Note::user_id.eq(user_id) & Note::course_id.eq(course_id))
        .order_by(Note::updated_at.desc())
        .order_by(Note::id.desc())
        .limit(500)
        .get()
        .await
        .map_err(sistem)
}

// ---------------------------------------------------------------------------
// Sertifikat
// ---------------------------------------------------------------------------

fn segmen_kode() -> String {
    let raw = laravel::str::random(8).to_ascii_uppercase();
    let bersih: String = raw.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    if bersih.len() >= 8 {
        bersih[..8].to_owned()
    } else {
        "ABCD1234".to_owned()
    }
}

async fn kode_unik() -> Hasil<String> {
    for _ in 0..20 {
        let segmen = segmen_kode();
        let kode = format_kode(&segmen[..4], &segmen[4..8]);
        let ada = Certificate::query()
            .filter(Certificate::code.eq(&kode))
            .exists()
            .await
            .map_err(sistem)?;
        if !ada {
            return Ok(kode);
        }
    }
    let segmen = segmen_kode();
    Ok(format_kode(&segmen[..4], &segmen[4..8]))
}

pub async fn terbitkan_sertifikat(user_id: u64, course_id: u64) -> Hasil<Certificate> {
    let enr = ambil_enrollment_saya(user_id, course_id).await?;
    let metrik = hitung_metrik(&enr).await?;
    boleh_terbit(enr.completed_at.is_some(), metrik.total, metrik.done, metrik.percent)?;
    if let Some(existing) = Certificate::query()
        .filter(Certificate::user_id.eq(user_id) & Certificate::course_id.eq(course_id))
        .first()
        .await
        .map_err(sistem)?
    {
        return Ok(existing);
    }
    let course = ambil_course(course_id).await?;
    let recipient = User::find(user_id).await.map_err(sistem)?;
    let mentor = User::find(course.mentor_id).await.map_err(sistem)?;
    let template = katalog_actions::template_tersimpan(&course).map(|t| TemplateMeta {
        image_key: Some(t.image_key),
        name_pos: Some(PosisiMeta {
            x: t.nama_x,
            y: t.nama_y,
        }),
        code_pos: Some(PosisiMeta {
            x: t.kode_x,
            y: t.kode_y,
        }),
        name_font_size: t.nama_font_size,
        code_font_size: t.kode_font_size,
    });
    let meta = MetaSertifikat {
        recipient_name: recipient.map(|u| u.name).unwrap_or_else(|| "Peserta".to_owned()),
        course_title: course.title.clone(),
        mentor_name: mentor.map(|u| u.name).unwrap_or_else(|| "Mentor".to_owned()),
        mentor_role: "Ketua Program".to_owned(),
        platform: "LMS Medroid".to_owned(),
        template,
    };
    let code = kode_unik().await?;
    let issued_at = enr.completed_at.unwrap_or_else(sekarang);
    let meta_json = Some(Json(meta));
    create!(Certificate {
        code,
        user_id,
        course_id,
        mentor_id: course.mentor_id,
        issued_at,
        status: "processing",
        meta: meta_json,
    })
    .await
    .map_err(sistem)
}

fn lease_aktif(cert: &Certificate) -> bool {
    cert.lease_until.is_some_and(|t| t > laravel::now().timestamp())
}

/// Klaim satu pekerjaan render: processing, percobaan belum habis, lease bebas.
/// ponytail: klaim baca-then-tulis belum atomik; upgrade path: update kondisional atas lease lama.
pub async fn klaim_render(code: &str) -> Hasil<Option<Certificate>> {
    let code = normalisasi_kode(code);
    if !kode_valid(&code) {
        return Ok(None);
    }
    let Some(mut cert) = Certificate::query()
        .filter(Certificate::code.eq(&code))
        .first()
        .await
        .map_err(sistem)?
    else {
        return Ok(None);
    };
    if !boleh_klaim_render(&cert.status, cert.attempts, lease_aktif(&cert)) {
        return Ok(None);
    }
    let lease = Some(lease_berakhir());
    update!(cert { lease_until: lease }).await.map_err(sistem)?;
    cert.lease_until = lease;
    Ok(Some(cert))
}

/// Tandai render selesai dan simpan kunci PDF hasil render.
pub async fn selesaikan_render(code: &str, pdf_key: &str) -> Hasil<Certificate> {
    let code = normalisasi_kode(code);
    let mut cert = Certificate::query()
        .filter(Certificate::code.eq(&code))
        .first()
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Sertifikat tidak ditemukan"))?;
    let kunci = Some(pdf_key.to_owned());
    let status = "ready".to_owned();
    update!(cert {
        pdf_key: kunci.clone(),
        status: status.clone(),
        lease_until: None::<Timestamp>
    })
    .await
    .map_err(sistem)?;
    cert.pdf_key = kunci;
    cert.status = status;
    cert.lease_until = None;
    Ok(cert)
}

/// Catat kegagalan render: percobaan bertambah, lease langsung bebas lagi.
pub async fn gagalkan_render(code: &str) -> Hasil<Certificate> {
    let code = normalisasi_kode(code);
    let mut cert = Certificate::query()
        .filter(Certificate::code.eq(&code))
        .first()
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Sertifikat tidak ditemukan"))?;
    let attempts = percobaan_berikutnya(cert.attempts);
    let lease = Some(sekarang());
    update!(cert {
        attempts,
        lease_until: lease
    })
    .await
    .map_err(sistem)?;
    cert.attempts = attempts;
    cert.lease_until = lease;
    Ok(cert)
}

/// Baris render yang macet/terlupakan untuk dipindai job kemudian.
pub async fn daftar_render_tersangkut(limit: u64) -> Hasil<Vec<Certificate>> {
    Certificate::query()
        .filter(
            Certificate::status.eq("processing")
                & Certificate::attempts.lt(MAKS_PERCOBAAN_RENDER)
                & (Certificate::lease_until.is_null() | Certificate::lease_until.is_past()),
        )
        .order_by(Certificate::issued_at)
        .order_by(Certificate::id)
        .limit(limit.clamp(1, 50))
        .get()
        .await
        .map_err(sistem)
}

/// Snapshot teks PDF dari meta sertifikat; nilai kosong jatuh ke teks umum.
fn data_pdf_sertifikat(cert: &Certificate) -> DataSertifikatPdf {
    let meta = cert.meta.as_ref().map(|m| m.0.clone()).unwrap_or_default();
    let isi = |nilai: String, bawaan: &str| {
        if nilai.trim().is_empty() {
            bawaan.to_owned()
        } else {
            nilai
        }
    };
    DataSertifikatPdf {
        kode: cert.code.clone(),
        nama_penerima: isi(meta.recipient_name, "Peserta"),
        judul_kursus: isi(meta.course_title, "Kursus"),
        nama_mentor: isi(meta.mentor_name, "Mentor"),
        peran_mentor: isi(meta.mentor_role, "Mentor"),
        platform: isi(meta.platform, "LMS"),
        tanggal_terbit: cert.issued_at.to_string(),
    }
}

/// Catat PDF sertifikat sebagai baris media (idempoten) supaya matriks
/// playback punya metadata objek; kegagalan hanya dicatat.
async fn catat_berkas_sertifikat(cert: &Certificate, ukuran_bytes: u64) {
    let Some(key) = cert.pdf_key.clone() else {
        return;
    };
    let berkas = BerkasSertifikat {
        key,
        mime: "application/pdf".to_owned(),
        ukuran_bytes,
        pemilik_user_id: cert.user_id,
        course_id: cert.course_id,
    };
    match laravel::resolve::<dyn PendaftarMedia>().await {
        Ok(pendaftar) => {
            if let Err(galat) = pendaftar.catat_sertifikat(berkas).await {
                tracing::warn!(kode = %cert.code, error = %galat.pesan, "catat berkas sertifikat gagal");
            }
        }
        Err(galat) => tracing::warn!(kode = %cert.code, error = %galat, "pendaftar media tidak tersedia"),
    }
}

/// Kirim PDF sertifikat ke pemiliknya; kegagalan hanya dicatat karena
/// sertifikatnya sudah siap dan bisa diunduh dari halaman sertifikat.
async fn kirim_email_sertifikat(cert: &Certificate, pdf: &[u8]) {
    let user = match User::find(cert.user_id).await {
        Ok(Some(user)) => user,
        Ok(None) => return,
        Err(galat) => {
            tracing::warn!(kode = %cert.code, error = %galat, "pemilik sertifikat tidak termuat");
            return;
        }
    };
    let subjek = format!("Sertifikat Anda sudah terbit - {}", cert.code);
    let isi = format!(
        "Halo {},\n\nSelamat! Sertifikat penyelesaian kursus Anda sudah terbit.\n\
         Kode sertifikat: {}\n\
         PDF sertifikat terlampir pada email ini.\n\n\
         Anda juga dapat melihatnya di halaman Sertifikat Saya.",
        user.name, cert.code
    );
    let lampiran = Attachment::from_bytes(pdf.to_vec(), format!("{}.pdf", cert.code)).content_type("application/pdf");
    if let Err(galat) = mail::to(user.email)
        .send(Message::new().subject(subjek).text(isi).attach(lampiran))
        .await
    {
        tracing::warn!(kode = %cert.code, error = %galat, "kirim email sertifikat gagal");
    }
}

/// Render satu sertifikat yang sudah diklaim: PDF, unggah, tandai selesai,
/// catat media, lalu email pemilik. Galat unggah dikembalikan agar percobaan
/// dicatat pemanggil.
async fn render_sertifikat_terklaim(cert: &Certificate) -> Hasil<()> {
    let pdf = render_pdf_sertifikat(&data_pdf_sertifikat(cert));
    let key = kunci_pdf_sertifikat(&cert.code);
    let penyimpan = laravel::resolve::<dyn Penyimpan>().await.map_err(sistem)?;
    penyimpan.unggah(&key, &pdf).await?;
    let selesai = selesaikan_render(&cert.code, &key).await?;
    catat_berkas_sertifikat(&selesai, pdf.len() as u64).await;
    kirim_email_sertifikat(&selesai, &pdf).await;
    Ok(())
}

/// Klaim dan render satu sertifikat berdasarkan kode. `Ok(false)` bila tidak
/// ada yang bisa diklaim (sudah siap, lease aktif, atau percobaan habis).
pub async fn render_sertifikat_kode(kode: &str) -> Hasil<bool> {
    let Some(cert) = klaim_render(kode).await? else {
        return Ok(false);
    };
    match render_sertifikat_terklaim(&cert).await {
        Ok(()) => Ok(true),
        Err(galat) => {
            let _ = gagalkan_render(&cert.code).await;
            Err(galat)
        }
    }
}

/// Satu putaran pekerja render: pindai antrean macet lalu render satu per satu.
/// Kegagalan satu baris dicatat dan dilewati; jumlah sukses dikembalikan.
pub async fn render_sertifikat_tertunda(limit: u64) -> Hasil<u64> {
    let rows = daftar_render_tersangkut(limit).await?;
    let mut selesai = 0u64;
    for row in rows {
        match render_sertifikat_kode(&row.code).await {
            Ok(true) => selesai += 1,
            Ok(false) => {}
            Err(galat) => {
                tracing::warn!(kode = %row.code, error = %galat.pesan, "render sertifikat gagal");
            }
        }
    }
    Ok(selesai)
}

#[derive(Clone, Debug)]
pub struct VerifikasiSertifikat {
    pub valid: bool,
    pub code: Option<String>,
    pub holder_name: Option<String>,
    pub holder_email: Option<String>,
    pub course_title: Option<String>,
    pub mentor_name: Option<String>,
    pub issued_at: Option<Timestamp>,
}

pub async fn verifikasi_kode(code: &str) -> Hasil<VerifikasiSertifikat> {
    let code = normalisasi_kode(code);
    if !kode_valid(&code) {
        return Err(tidak_valid("Format kode tidak valid"));
    }
    let Some(cert) = Certificate::query()
        .filter(Certificate::code.eq(&code))
        .first()
        .await
        .map_err(sistem)?
    else {
        return Ok(VerifikasiSertifikat {
            valid: false,
            code: None,
            holder_name: None,
            holder_email: None,
            course_title: None,
            mentor_name: None,
            issued_at: None,
        });
    };
    let holder = User::find(cert.user_id).await.map_err(sistem)?;
    let course = Course::find(cert.course_id).await.map_err(sistem)?;
    let mentor = User::find(cert.mentor_id).await.map_err(sistem)?;
    Ok(VerifikasiSertifikat {
        valid: true,
        code: Some(cert.code.clone()),
        holder_name: holder.as_ref().map(|u| u.name.clone()),
        holder_email: holder.as_ref().map(|u| samarkan_email(&u.email)),
        course_title: course.map(|c| c.title),
        mentor_name: mentor.map(|u| u.name),
        issued_at: Some(cert.issued_at),
    })
}

#[derive(Clone, Debug)]
pub struct SertifikatDenganJudul {
    pub certificate: Certificate,
    pub course_title: Option<String>,
}

pub async fn daftar_sertifikat_saya(user_id: u64, page: u64, limit: u64) -> Hasil<(Vec<SertifikatDenganJudul>, i64)> {
    let page = page.max(1);
    let per_page = limit.clamp(1, 100);
    let total: i64 = Certificate::query()
        .filter(Certificate::user_id.eq(user_id))
        .count()
        .await
        .map_err(sistem)? as i64;
    let rows = Certificate::query()
        .filter(Certificate::user_id.eq(user_id))
        .order_by(Certificate::issued_at.desc())
        .order_by(Certificate::id.desc())
        .for_page(page, per_page)
        .get()
        .await
        .map_err(sistem)?;
    let course_ids: Vec<u64> = rows
        .iter()
        .map(|c| c.course_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let daftar_course_certs: Vec<Course> = if course_ids.is_empty() {
        Vec::new()
    } else {
        Course::query()
            .filter(Course::id.is_in(course_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let judul_by_id: HashMap<u64, String> = daftar_course_certs.into_iter().map(|c| (c.id, c.title)).collect();
    let items = rows
        .into_iter()
        .map(|cert| SertifikatDenganJudul {
            course_title: judul_by_id.get(&cert.course_id).cloned(),
            certificate: cert,
        })
        .collect();
    Ok((items, total))
}

#[derive(Clone, Debug)]
pub struct SertifikatAdminItem {
    pub certificate: Certificate,
    pub course_title: Option<String>,
    pub holder_name: Option<String>,
    pub holder_email: Option<String>,
}

pub async fn daftar_semua_sertifikat(pelaku: &Pelaku, page: u64, limit: u64) -> Hasil<(Vec<SertifikatAdminItem>, i64)> {
    if !pelaku.admin {
        return Err(tidak_berizin("Khusus admin"));
    }
    let page = page.clamp(1, 500);
    let per_page = limit.clamp(1, 100);
    let total: i64 = Certificate::query()
        .filter(Certificate::id.gt(0))
        .count()
        .await
        .map_err(sistem)? as i64;
    let rows = Certificate::query()
        .filter(Certificate::id.gt(0))
        .order_by(Certificate::issued_at.desc())
        .order_by(Certificate::id.desc())
        .for_page(page, per_page)
        .get()
        .await
        .map_err(sistem)?;
    let course_ids: Vec<u64> = rows
        .iter()
        .map(|c| c.course_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let user_ids: Vec<u64> = rows
        .iter()
        .map(|c| c.user_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let daftar_course_all: Vec<Course> = if course_ids.is_empty() {
        Vec::new()
    } else {
        Course::query()
            .filter(Course::id.is_in(course_ids))
            .get()
            .await
            .map_err(sistem)?
    };
    let judul_by_id: HashMap<u64, String> = daftar_course_all.into_iter().map(|c| (c.id, c.title)).collect();
    let peta_orang = nama_peserta(&user_ids).await?;
    let items = rows
        .into_iter()
        .map(|cert| {
            let orang = peta_orang.get(&cert.user_id);
            SertifikatAdminItem {
                course_title: judul_by_id.get(&cert.course_id).cloned(),
                holder_name: orang.map(|u| u.name.clone()),
                holder_email: orang.map(|u| u.email.clone()),
                certificate: cert,
            }
        })
        .collect();
    Ok((items, total))
}
