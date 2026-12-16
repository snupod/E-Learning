//! Audit pola `update!` (2026-12-16): aksi belajar yang mengubah baris lewat
//! `update!` instance harus tertulis di DB. Setiap langkah dibaca ulang
//! dari DB, bukan dari nilai balikan aksi.

use app::modules::belajar::actions::{
    NilaiPengumpulanMasuk, Pelaku, PengumpulanBaru, TugasBaru, TugasTambal, buat_tugas, enroll, gagalkan_render,
    hitung_ulang_progres_untuk, klaim_render, kumpul_tugas, nilai_esai, nilai_pengumpulan, selesaikan_render,
    simpan_catatan, simpan_posisi, tandai_selesai, terbitkan_sertifikat, ubah_tugas,
};
use app::modules::belajar::domain::{JenisTugas, SoalTugas, SumberEnrollment};
use app::modules::belajar::models::{
    Assignment, AssignmentSubmission, Certificate, Enrollment, LectureProgress, QuizAttempt,
};
use app::modules::identitas::models::User;
use app::modules::katalog::models::{Course, Lecture, Quiz, QuizQuestion, Section};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn audit_update_belajar_tersimpan_di_db(_app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let pelaku_mentor = Pelaku {
        user_id: mentor.id,
        admin: false,
        mentor: true,
    };
    let pelaku_siswa = Pelaku {
        user_id: siswa.id,
        admin: false,
        mentor: false,
    };

    let course = create!(Course {
        title: "Kursus Audit Belajar",
        slug: format!("audit-belajar-{}", mentor.id),
        summary: "Ringkasan audit",
        description: "Deskripsi audit",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        ..
    })
    .await?;
    let section = create!(Section {
        title: "Bab Audit",
        order: 1,
        course_id: course.id,
        ..
    })
    .await?;
    let materi = create!(Lecture {
        title: "Materi Audit",
        lecture_type: "article",
        content_body: Some("isi materi audit".to_owned()),
        course_id: course.id,
        section_id: section.id,
        order: 1,
        ..
    })
    .await?;
    let kuis_lecture = create!(Lecture {
        title: "Kuis Audit",
        lecture_type: "quiz",
        course_id: course.id,
        section_id: section.id,
        order: 2,
        ..
    })
    .await?;

    let enr = enroll(&pelaku_siswa, course.id, SumberEnrollment::Free)
        .await
        .expect("enroll harus sukses");

    // simpan_posisi: buat baris lalu ubah lewat jalur update (posisi 42 -> 99)
    simpan_posisi(siswa.id, course.id, materi.id, 42, None, None)
        .await
        .expect("simpan posisi pertama harus sukses");
    simpan_posisi(siswa.id, course.id, materi.id, 99, None, None)
        .await
        .expect("simpan posisi kedua harus sukses");
    let baris = LectureProgress::query()
        .filter(LectureProgress::enrollment_id.eq(enr.id) & LectureProgress::lecture_id.eq(materi.id))
        .first()
        .await?
        .expect("baris progres harus ada");
    assert_eq!(baris.position_sec, 99);
    assert!(baris.last_watched_at.is_some());

    let enr_terbaca = Enrollment::find(enr.id).await?.expect("enrollment harus ada");
    assert_eq!(enr_terbaca.last_lecture_id, Some(materi.id));

    // simpan_catatan dua kali: kedua lewat jalur update
    simpan_catatan(siswa.id, course.id, materi.id, "catatan pertama")
        .await
        .expect("simpan catatan pertama harus sukses");
    simpan_catatan(siswa.id, course.id, materi.id, "catatan kedua audit")
        .await
        .expect("simpan catatan kedua harus sukses");
    let catatan = app::modules::belajar::actions::ambil_catatan_saya(siswa.id, course.id, materi.id)
        .await
        .expect("ambil catatan harus sukses")
        .expect("catatan harus ada");
    assert_eq!(catatan.body, "catatan kedua audit");

    // nilai_esai: attempt pending -> graded tersimpan
    let quiz = create!(Quiz {
        pass_score: 70,
        max_attempts: 3,
        show_answers: false,
        lecture_id: kuis_lecture.id,
        ..
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Jelaskan proses fotosintesis".to_owned(),
        question_type: "essay",
        order: 1,
        quiz_id: quiz.id,
        ..
    })
    .await?;
    let attempt = create!(QuizAttempt {
        enrollment_id: enr.id,
        lecture_id: kuis_lecture.id,
        user_id: siswa.id,
        essay_answers: Json(vec!["Jawaban esai audit".to_owned()]),
        status: "pending",
        ..
    })
    .await?;
    nilai_esai(
        &pelaku_mentor,
        course.id,
        attempt.id,
        90,
        Some("Baik sekali".to_owned()),
    )
    .await
    .expect("nilai esai harus sukses");
    let terbaca = QuizAttempt::find(attempt.id).await?.expect("attempt harus ada");
    assert_eq!(terbaca.score, 90);
    assert!(terbaca.passed);
    assert_eq!(terbaca.status, "graded");
    assert_eq!(terbaca.feedback.as_deref(), Some("Baik sekali"));
    assert_eq!(terbaca.graded_by, Some(mentor.id));
    assert!(terbaca.graded_at.is_some());

    // tandai_selesai: baris progres yang ada -> completed tersimpan + progres 100%
    tandai_selesai(siswa.id, course.id, materi.id)
        .await
        .expect("tandai selesai harus sukses");
    let baris = LectureProgress::query()
        .filter(LectureProgress::enrollment_id.eq(enr.id) & LectureProgress::lecture_id.eq(materi.id))
        .first()
        .await?
        .expect("baris progres harus ada");
    assert!(baris.completed);
    assert!(baris.completed_at.is_some());

    hitung_ulang_progres_untuk(siswa.id, course.id)
        .await
        .expect("hitung ulang progres harus sukses");
    let enr_terbaca = Enrollment::find(enr.id).await?.expect("enrollment harus ada");
    assert_eq!(enr_terbaca.progress_percent, 100);
    assert!(enr_terbaca.completed_at.is_some());

    // ubah_tugas esai
    let tugas = buat_tugas(
        &pelaku_mentor,
        course.id,
        TugasBaru {
            title: "Tugas esai audit".to_owned(),
            instructions: "Tulis jawaban esai dengan lengkap.".to_owned(),
            jenis: JenisTugas::Essay,
            sub_section_id: None,
            section_id: Some(section.id),
            is_preview: false,
            due_at: None,
            max_score: 100,
            pass_score: 60,
            max_attempts: 3,
            show_answers: false,
            questions: Vec::new(),
        },
    )
    .await
    .expect("buat tugas esai harus sukses");
    ubah_tugas(
        &pelaku_mentor,
        tugas.assignment.id,
        TugasTambal {
            title: Some("Tugas esai audit revisi".to_owned()),
            max_score: Some(80),
            ..Default::default()
        },
    )
    .await
    .expect("ubah tugas harus sukses");
    let terbaca = Assignment::find(tugas.assignment.id).await?.expect("tugas harus ada");
    assert_eq!(terbaca.title, "Tugas esai audit revisi");
    assert_eq!(terbaca.max_score, 80);

    // kumpul_tugas esai dua kali: kedua lewat jalur update, lalu dinilai
    let kumpul1 = kumpul_tugas(
        &pelaku_siswa,
        tugas.assignment.id,
        PengumpulanBaru {
            text: Some("jawaban pertama".to_owned()),
            file_key: None,
            file_name: None,
            answers: Vec::new(),
        },
    )
    .await
    .expect("kumpul esai pertama harus sukses");
    kumpul_tugas(
        &pelaku_siswa,
        tugas.assignment.id,
        PengumpulanBaru {
            text: Some("jawaban kedua audit".to_owned()),
            file_key: None,
            file_name: None,
            answers: Vec::new(),
        },
    )
    .await
    .expect("kumpul esai kedua harus sukses");
    let terbaca = AssignmentSubmission::find(kumpul1.submission.id)
        .await?
        .expect("pengumpulan harus ada");
    assert_eq!(terbaca.text, "jawaban kedua audit");

    nilai_pengumpulan(
        &pelaku_mentor,
        kumpul1.submission.id,
        NilaiPengumpulanMasuk {
            score: 75,
            feedback: Some("Bagus".to_owned()),
        },
    )
    .await
    .expect("nilai pengumpulan harus sukses");
    let terbaca = AssignmentSubmission::find(kumpul1.submission.id)
        .await?
        .expect("pengumpulan harus ada");
    assert_eq!(terbaca.status, "graded");
    assert_eq!(terbaca.score, Some(75));
    assert_eq!(terbaca.feedback, "Bagus");
    assert!(terbaca.passed);
    assert_eq!(terbaca.graded_by, Some(mentor.id));

    // kumpul_tugas mcq dua kali: kedua lewat jalur update (salah -> benar)
    let tugas_mcq = buat_tugas(
        &pelaku_mentor,
        course.id,
        TugasBaru {
            title: "Tugas mcq audit".to_owned(),
            instructions: "Pilih jawaban yang benar.".to_owned(),
            jenis: JenisTugas::Mcq,
            sub_section_id: None,
            section_id: Some(section.id),
            is_preview: false,
            due_at: None,
            max_score: 100,
            pass_score: 60,
            max_attempts: 3,
            show_answers: true,
            questions: vec![SoalTugas {
                prompt: "Ibu kota Indonesia?".to_owned(),
                options: vec!["Jakarta".to_owned(), "Bandung".to_owned()],
                correct_index: Some(0),
                is_multi: false,
                correct_indexes: Vec::new(),
            }],
        },
    )
    .await
    .expect("buat tugas mcq harus sukses");
    let kumpul_mcq1 = kumpul_tugas(
        &pelaku_siswa,
        tugas_mcq.assignment.id,
        PengumpulanBaru {
            text: None,
            file_key: None,
            file_name: None,
            answers: vec![json!(1)],
        },
    )
    .await
    .expect("kumpul mcq pertama harus sukses");
    kumpul_tugas(
        &pelaku_siswa,
        tugas_mcq.assignment.id,
        PengumpulanBaru {
            text: None,
            file_key: None,
            file_name: None,
            answers: vec![json!(0)],
        },
    )
    .await
    .expect("kumpul mcq kedua harus sukses");
    let terbaca = AssignmentSubmission::find(kumpul_mcq1.submission.id)
        .await?
        .expect("pengumpulan mcq harus ada");
    assert_eq!(terbaca.status, "graded");
    assert_eq!(terbaca.score, Some(100));
    assert_eq!(terbaca.correct_count, 1);
    assert_eq!(terbaca.attempts_used, 2);
    assert!(terbaca.passed);

    // Sertifikat: klaim lease -> gagalkan (attempts+1) -> selesaikan (ready + pdf_key)
    let sertifikat = terbitkan_sertifikat(siswa.id, course.id)
        .await
        .expect("terbitkan sertifikat harus sukses");
    let klaim = klaim_render(&sertifikat.code)
        .await
        .expect("klaim render harus sukses")
        .expect("klaim render harus menghasilkan baris");
    assert!(klaim.lease_until.is_some());
    let terbaca = Certificate::query()
        .filter(Certificate::code.eq(&sertifikat.code))
        .first()
        .await?
        .expect("sertifikat harus ada");
    assert!(terbaca.lease_until.is_some());
    let attempts_awal = terbaca.attempts;

    gagalkan_render(&sertifikat.code)
        .await
        .expect("gagalkan render harus sukses");
    let terbaca = Certificate::query()
        .filter(Certificate::code.eq(&sertifikat.code))
        .first()
        .await?
        .expect("sertifikat harus ada");
    assert_eq!(terbaca.attempts, attempts_awal + 1);
    assert!(terbaca.lease_until.is_some());

    selesaikan_render(&sertifikat.code, "certificates/audit-belajar.pdf")
        .await
        .expect("selesaikan render harus sukses");
    let terbaca = Certificate::query()
        .filter(Certificate::code.eq(&sertifikat.code))
        .first()
        .await?
        .expect("sertifikat harus ada");
    assert_eq!(terbaca.status, "ready");
    assert_eq!(terbaca.pdf_key.as_deref(), Some("certificates/audit-belajar.pdf"));
    assert_eq!(terbaca.lease_until, None);

    Ok(())
}
