//! Feature test HTTP JSON API modul belajar (alur utuh): enroll gratis,
//! progres video/kuis/tugas, nilai esai mentor, catatan, sertifikat.
//! Pola sesi mengikuti `tests/smoke_grup.rs` (cookie login identitas
//! dibawa ke grup api); peran dibuat eksplisit lewat factory.

use app::modules::belajar::models::Enrollment;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Course, Lecture, Quiz, QuizQuestion, Section};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::{mail, queue};

async fn masuk(app: &Application, user: &User) -> laravel::testing::TestResponse {
    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(user);
    login
}

#[laravel::test]
async fn alur_belajar_lengkap_enroll_progres_kuis_tugas_catatan_sertifikat(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true, name: "Siswa HTTP" }).await?;
    let login_siswa = masuk(&app, &siswa).await;
    let login_mentor = masuk(&app, &mentor).await;

    let course = create!(Course {
        title: "Kursus HTTP Belajar",
        slug: format!("http-belajar-{}", mentor.id),
        summary: "Ringkasan uji HTTP",
        description: "Deskripsi uji HTTP yang cukup panjang",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        welcome_message: "Halo peserta HTTP",
        congrats_message: "Selamat selesai",
        mentor_id: mentor.id,
        category_id: None,
        ..
    })
    .await?;
    let section = create!(Section {
        title: "Bab Satu",
        order: 0,
        course_id: course.id,
        ..
    })
    .await?;
    let video = create!(Lecture {
        title: "Video Pembuka",
        lecture_type: "video",
        video_key: "video-uji.mp4",
        duration_sec: 2,
        order: 0,
        course_id: course.id,
        section_id: section.id,
        sub_section_id: None,
        ..
    })
    .await?;
    let kuis_mcq = create!(Lecture {
        title: "Kuis Pilihan Ganda",
        lecture_type: "quiz",
        order: 1,
        course_id: course.id,
        section_id: section.id,
        sub_section_id: None,
        ..
    })
    .await?;
    let kuis_esai = create!(Lecture {
        title: "Kuis Esai",
        lecture_type: "quiz",
        order: 2,
        course_id: course.id,
        section_id: section.id,
        sub_section_id: None,
        ..
    })
    .await?;

    let quiz_mcq = create!(Quiz {
        pass_score: 70,
        max_attempts: 3,
        show_answers: true,
        lecture_id: kuis_mcq.id,
        ..
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Ibu kota Indonesia?",
        question_type: "mcq",
        options: Some(Json(vec!["Bandung".to_owned(), "Jakarta".to_owned()])),
        answer_index: Some(1),
        order: 0,
        quiz_id: quiz_mcq.id,
        ..
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Dua tambah dua?",
        question_type: "mcq",
        options: Some(Json(vec!["4".to_owned(), "5".to_owned()])),
        answer_index: Some(0),
        order: 1,
        quiz_id: quiz_mcq.id,
        ..
    })
    .await?;

    let quiz_esai = create!(Quiz {
        pass_score: 70,
        max_attempts: 3,
        show_answers: false,
        lecture_id: kuis_esai.id,
        ..
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Pilih jawaban benar",
        question_type: "mcq",
        options: Some(Json(vec!["Benar".to_owned(), "Salah".to_owned()])),
        answer_index: Some(0),
        order: 0,
        quiz_id: quiz_esai.id,
        ..
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Jelaskan alasanmu",
        question_type: "essay",
        options: None,
        answer_index: None,
        order: 1,
        quiz_id: quiz_esai.id,
        ..
    })
    .await?;

    // Enroll kursus gratis published; duplikat -> 409.
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok()
        .assert_json_path("course_id", course.id);
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_status(409);

    // Video belum tuntas: tandai selesai ditolak 422.
    app.post(format!("/api/enrollments/{}/progress", course.id))
        .with_cookies_from(&login_siswa)
        .json(json!({ "lecture_id": video.id }))
        .await
        .assert_status(422);

    // Posisi video sampai akhir (durasi fixture 2 dtk), lalu tandai selesai.
    app.post(format!("/api/enrollments/{}/lectures/{}/position", course.id, video.id))
        .with_cookies_from(&login_siswa)
        .json(json!({ "position_sec": 0 }))
        .await
        .assert_ok();
    app.post(format!("/api/enrollments/{}/lectures/{}/position", course.id, video.id))
        .with_cookies_from(&login_siswa)
        .json(json!({ "position_sec": 2, "duration_sec": 2, "finished": true }))
        .await
        .assert_ok();
    app.post(format!("/api/enrollments/{}/progress", course.id))
        .with_cookies_from(&login_siswa)
        .json(json!({ "lecture_id": video.id }))
        .await
        .assert_ok()
        .assert_json_path("done", 1)
        .assert_json_path("total", 3)
        .assert_json_path("percent", 33);

    // Kuis MCQ lulus -> progres naik.
    app.post(format!(
        "/api/learning/{}/lectures/{}/quiz-attempt",
        course.id, kuis_mcq.id
    ))
    .with_cookies_from(&login_siswa)
    .json(json!({ "answers": [1, 0] }))
    .await
    .assert_ok()
    .assert_json_path("score", 100)
    .assert_json_path("passed", true)
    .assert_json_path("progress.percent", 66);

    // Tugas MCQ dibuat mentor (terpasang di bab), siswa kumpul -> auto-nilai.
    let tugas = app
        .post(format!("/api/mentor/courses/{}/assignments", course.id))
        .with_cookies_from(&login_mentor)
        .json(json!({
            "title": "Tugas Pilihan Ganda",
            "instructions": "Jawab semua soal pilihan ganda berikut ini",
            "type": "mcq",
            "section_id": section.id,
            "max_score": 100,
            "pass_score": 70,
            "max_attempts": 3,
            "show_answers": true,
            "questions": [
                { "prompt": "Pilihlah jawaban A yang benar", "options": ["A", "B"], "correct_index": 1 },
                { "prompt": "Pilihlah jawaban C yang benar", "options": ["C", "D"], "correct_index": 0 }
            ]
        }))
        .await;
    tugas.assert_ok();
    let body_tugas: serde_json::Value = tugas.json();
    let assignment_id = body_tugas["assignment"]["id"]
        .as_u64()
        .expect("tugas mentor wajib membawa id");
    // Total progres kini 4 komponen (3 materi + 1 tugas terpasang).

    app.post(format!("/api/assignments/{assignment_id}/submit"))
        .with_cookies_from(&login_siswa)
        .json(json!({ "answers": [1, 0] }))
        .await
        .assert_ok()
        .assert_json_path("submission.status", "graded")
        .assert_json_path("submission.score", 100)
        .assert_json_path("submission.passed", true)
        .assert_json_path("submission.correct", 2);

    // Catatan pribadi: PUT lalu GET kembali.
    app.put("/api/notes")
        .with_cookies_from(&login_siswa)
        .json(json!({
            "course_id": course.id,
            "lecture_id": video.id,
            "body": "Catatan penting dari video pembuka"
        }))
        .await
        .assert_ok()
        .assert_json_path("body", "Catatan penting dari video pembuka");
    app.get(format!("/api/notes?course_id={}&lecture_id={}", course.id, video.id))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_path("body", "Catatan penting dari video pembuka");

    // Sertifikat sebelum 100% (kuis esai belum dikerjakan) -> 422.
    app.post("/api/certificates/issue")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_status(422);

    // Kuis campuran esai: pending, mentor menilai -> lulus, progres 100%.
    app.post(format!(
        "/api/learning/{}/lectures/{}/quiz-attempt",
        course.id, kuis_esai.id
    ))
    .with_cookies_from(&login_siswa)
    .json(json!({ "answers": [0, "Alasan esai peserta yang cukup terperinci"] }))
    .await
    .assert_ok()
    .assert_json_path("passed", false)
    .assert_json_path("pending_review", true);

    let pending = app
        .get(format!("/api/mentor/courses/{}/quiz-grading", course.id))
        .with_cookies_from(&login_mentor)
        .await;
    pending.assert_ok();
    let body_pending: serde_json::Value = pending.json();
    let attempt_id = body_pending["items"][0]["attempt_id"]
        .as_u64()
        .expect("daftar esai menunggu wajib membawa attempt_id");

    app.post(format!(
        "/api/mentor/courses/{}/quiz-grading/{}/grade",
        course.id, attempt_id
    ))
    .with_cookies_from(&login_mentor)
    .json(json!({ "score": 90, "feedback": "Esai bagus sekali" }))
    .await
    .assert_ok()
    .assert_json_path("status", "graded")
    .assert_json_path("passed", true);

    app.get(format!("/api/enrollments/{}/progress", course.id))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_path("percent", 100);

    let enrollment = Enrollment::first_where(Enrollment::user_id.eq(siswa.id) & Enrollment::course_id.eq(course.id))
        .await?
        .expect("enrollment harus tersimpan");
    assert_eq!(enrollment.progress_percent, 100);

    // Sertifikat kini terbit; verifikasi publik by code tanpa login.
    let terbit = app
        .post("/api/certificates/issue")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id }))
        .await;
    terbit.assert_ok().assert_json_path("status", "processing");
    let body_cert: serde_json::Value = terbit.json();
    let code = body_cert["code"]
        .as_str()
        .expect("sertifikat wajib membawa code")
        .to_owned();
    assert!(code.starts_with("LMS-"), "format kode sertifikat: {code}");

    app.get(format!("/api/certificates/verify?code={code}"))
        .await
        .assert_ok()
        .assert_json_path("valid", true)
        .assert_json_path("holder.name", "Siswa HTTP")
        .assert_json_path("course.title", "Kursus HTTP Belajar");

    Ok(())
}

#[laravel::test]
async fn gagal_belajar_http_tanpa_login_dan_kursus_berbayar_ditolak(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_siswa = masuk(&app, &siswa).await;

    let course_berbayar = create!(Course {
        title: "Kursus Berbayar HTTP",
        slug: format!("http-belajar-berbayar-{}", mentor.id),
        summary: "Ringkasan uji HTTP",
        description: "Deskripsi uji HTTP yang cukup panjang",
        price: 100_000,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: None,
        ..
    })
    .await?;

    // Tanpa sesi: endpoint terautentikasi menolak.
    app.post("/api/enrollments")
        .json(json!({ "course_id": course_berbayar.id }))
        .await
        .assert_unauthorized();

    // Enroll langsung kursus berbayar (sumber free) -> 422.
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course_berbayar.id }))
        .await
        .assert_status(422);

    // Course tak ada -> validasi exists -> 422.
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": 999_999_999 }))
        .await
        .assert_status(422);

    Ok(())
}
