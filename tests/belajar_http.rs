//! Feature test HTTP JSON API modul belajar (alur utuh): enroll gratis,
//! progres video/kuis/tugas, nilai esai mentor, catatan, sertifikat.
//! Pola sesi mengikuti `tests/smoke_grup.rs` (cookie login identitas
//! dibawa ke grup api); peran dibuat eksplisit lewat factory.

use app::events::KursusDiikuti;
use app::modules::belajar::models::{Enrollment, QuizAttempt};
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Course, Lecture, Quiz, QuizQuestion, Section};
use app::modules::pengaturan::models::AuditLog;
use laravel::db::Json;
use laravel::event;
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

#[laravel::test]
async fn alur_belajar_admin_grant_peserta_dan_statistik_kuis(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let mentor_lain = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true, name: "Peserta Grant" }).await?;
    let login_mentor = masuk(&app, &mentor).await;
    let login_siswa = masuk(&app, &siswa).await;

    let course = create!(Course {
        title: "Kursus Grant HTTP",
        slug: format!("http-grant-{}", mentor.id),
        summary: "Ringkasan uji grant",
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
    let section = create!(Section {
        title: "Bab Grant",
        order: 0,
        course_id: course.id,
        ..
    })
    .await?;
    let kuis_lecture = create!(Lecture {
        title: "Kuis Statistik",
        lecture_type: "quiz",
        order: 0,
        course_id: course.id,
        section_id: section.id,
        ..
    })
    .await?;
    let quiz = create!(Quiz {
        pass_score: 70,
        max_attempts: 3,
        show_answers: true,
        lecture_id: kuis_lecture.id,
        ..
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Satu tambah satu?",
        question_type: "mcq",
        options: Some(Json(vec!["1".to_owned(), "2".to_owned()])),
        answer_index: Some(1),
        order: 0,
        quiz_id: quiz.id,
        ..
    })
    .await?;

    // Admin memberi akses manual ke kursus berbayar.
    let grant = app
        .post("/api/admin/enrollments/grant")
        .acting_as(&admin)
        .json(json!({ "user_id": siswa.id, "course_id": course.id }))
        .await;
    grant
        .assert_ok()
        .assert_json_path("user_id", siswa.id)
        .assert_json_path("course_id", course.id)
        .assert_json_path("source", "manual");
    let enrollment_id = grant.json()["id"].as_u64().expect("enrollment.id wajib ada");

    // Grant kedua idempoten: mengembalikan baris yang sama.
    app.post("/api/admin/enrollments/grant")
        .acting_as(&admin)
        .json(json!({ "user_id": siswa.id, "course_id": course.id }))
        .await
        .assert_ok()
        .assert_json_path("id", enrollment_id);

    // Bukan admin: ditolak.
    app.post("/api/admin/enrollments/grant")
        .acting_as(&mentor)
        .json(json!({ "user_id": siswa.id, "course_id": course.id }))
        .await
        .assert_forbidden();

    // Mentor melihat pesertanya; siswa biasa ditolak.
    app.get("/api/enrollments/mentor/participants")
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_json_path("0.user_id", siswa.id)
        .assert_json_path("0.course_id", course.id)
        .assert_json_path("0.course_title", "Kursus Grant HTTP");
    app.get("/api/enrollments/mentor/participants")
        .with_cookies_from(&login_siswa)
        .await
        .assert_forbidden();

    // Dua percobaan: satu dinilai lulus, satu esai menunggu.
    create!(QuizAttempt {
        enrollment_id,
        lecture_id: kuis_lecture.id,
        user_id: siswa.id,
        score: 100,
        passed: true,
        status: "auto",
        ..
    })
    .await?;
    create!(QuizAttempt {
        enrollment_id,
        lecture_id: kuis_lecture.id,
        user_id: siswa.id,
        score: 50,
        passed: false,
        status: "pending",
        ..
    })
    .await?;

    app.get(format!("/api/mentor/courses/{}/quiz-stats", course.id))
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_json_path("course.id", course.id)
        .assert_json_path("summary.total_attempts", 1)
        .assert_json_path("summary.total_passed", 1)
        .assert_json_path("summary.overall_pass_rate", 100)
        .assert_json_path("summary.avg_score", 100)
        .assert_json_path("items.0.lecture_id", kuis_lecture.id)
        .assert_json_path("items.0.attempts", 1)
        .assert_json_path("items.0.passed", 1)
        .assert_json_path("items.0.pending_essays", 1);

    // Mentor lain bukan pengelola kursus ini.
    app.get(format!("/api/mentor/courses/{}/quiz-stats", course.id))
        .acting_as(&mentor_lain)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn alur_belajar_tugas_esai_kumpul_nilai_lalu_ubah_dan_hapus(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let mentor_lain = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_mentor = masuk(&app, &mentor).await;
    let login_siswa = masuk(&app, &siswa).await;

    let course = create!(Course {
        title: "Kursus Tugas Esai HTTP",
        slug: format!("http-tugas-esai-{}", mentor.id),
        summary: "Ringkasan uji tugas esai",
        description: "Deskripsi uji HTTP yang cukup panjang",
        price: 0,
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
    let section = create!(Section {
        title: "Bab Tugas",
        order: 0,
        course_id: course.id,
        ..
    })
    .await?;
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok();

    // Mentor membuat tugas esai terpasang di bab.
    let buat = app
        .post(format!("/api/mentor/courses/{}/assignments", course.id))
        .with_cookies_from(&login_mentor)
        .json(json!({
            "title": "Esai Refleksi",
            "instructions": "Tulis refleksi belajar Anda minimal satu paragraf.",
            "type": "essay",
            "section_id": section.id,
            "max_score": 100,
            "pass_score": 70,
        }))
        .await;
    buat.assert_ok().assert_json_path("assignment.assignment_type", "essay");
    let assignment_id = buat.json()["assignment"]["id"]
        .as_u64()
        .expect("assignment.id wajib ada");

    // Mentor lain tidak boleh mengubah tugas ini.
    app.patch(format!("/api/mentor/assignments/{assignment_id}"))
        .acting_as(&mentor_lain)
        .json(json!({ "title": "Coba Ambil Alih" }))
        .await
        .assert_forbidden();

    // Ubah judul + batas nilai.
    app.patch(format!("/api/mentor/assignments/{assignment_id}"))
        .with_cookies_from(&login_mentor)
        .json(json!({ "title": "Esai Refleksi Diubah", "max_score": 50 }))
        .await
        .assert_ok()
        .assert_json_path("assignment.title", "Esai Refleksi Diubah")
        .assert_json_path("assignment.max_score", 50);

    // Siswa mengumpulkan esai.
    let kumpul = app
        .post(format!("/api/assignments/{assignment_id}/submit"))
        .with_cookies_from(&login_siswa)
        .json(json!({ "text": "Refleksi saya selama belajar Rust dan HTTP API." }))
        .await;
    kumpul
        .assert_ok()
        .assert_json_path("submission.text", "Refleksi saya selama belajar Rust dan HTTP API.");
    let submission_id = kumpul.json()["submission"]["id"]
        .as_u64()
        .expect("submission.id wajib ada");

    // Mentor melihat pengumpulan, lalu menilai.
    app.get(format!("/api/mentor/assignments/{assignment_id}/submissions"))
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_json_path("items.0.id", submission_id)
        .assert_json_path("items.0.student_id", siswa.id)
        .assert_json_path("items.0.student_name", siswa.name.as_str());

    // Nilai melebihi max_score tugas -> 422 dari aturan domain.
    app.post(format!(
        "/api/mentor/assignments/{assignment_id}/submissions/{submission_id}/grade"
    ))
    .with_cookies_from(&login_mentor)
    .json(json!({ "score": 80 }))
    .await
    .assert_unprocessable();

    app.post(format!(
        "/api/mentor/assignments/{assignment_id}/submissions/{submission_id}/grade"
    ))
    .with_cookies_from(&login_mentor)
    .json(json!({ "score": 40, "feedback": "Perlu lebih rinci." }))
    .await
    .assert_ok()
    .assert_json_path("submission.status", "graded")
    .assert_json_path("submission.score", 40)
    .assert_json_path("submission.feedback", "Perlu lebih rinci.")
    .assert_json_path_where("submission.graded_at", |nilai: serde_json::Value| nilai.is_string());
    app.assert_database_has(
        "assignment_submissions",
        json!({ "id": submission_id, "status": "graded", "score": 40 }),
    )
    .await;

    // Hapus tugas: baris hilang.
    app.delete(format!("/api/mentor/assignments/{assignment_id}"))
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_missing("assignments", json!({ "id": assignment_id }))
        .await;

    Ok(())
}

/// Kursus ringkas untuk uji event/audit enrollment.
async fn kursus_uji(mentor_id: u64, label: &str) -> laravel::Result<Course> {
    create!(Course {
        title: format!("Kursus HTTP {label}"),
        slug: format!("http-{label}-{mentor_id}"),
        summary: "Ringkasan uji HTTP",
        description: "Deskripsi uji HTTP yang cukup panjang",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id,
        category_id: None,
        ..
    })
    .await
}

#[laravel::test]
async fn sukses_belajar_http_event_kursus_diikuti_hanya_saat_enrollment_baru(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_siswa = masuk(&app, &siswa).await;
    let kursus = kursus_uji(mentor.id, "event-enroll").await?;
    let events = event::fake().only::<KursusDiikuti>();

    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": kursus.id }))
        .await
        .assert_ok();
    events.assert_dispatched_times::<KursusDiikuti>(1);

    // Duplikat ditolak sebelum baris dibuat: event tidak dikirim ulang.
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": kursus.id }))
        .await
        .assert_status(409);
    events.assert_dispatched_times::<KursusDiikuti>(1);

    Ok(())
}

#[laravel::test]
async fn sukses_belajar_http_grant_admin_mencatat_audit_dan_tidak_mengulang_event(
    app: Application,
) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_admin = masuk(&app, &admin).await;
    let kursus = kursus_uji(mentor.id, "grant-audit").await?;

    app.post("/api/admin/enrollments/grant")
        .with_cookies_from(&login_admin)
        .json(json!({ "user_id": siswa.id, "course_id": kursus.id }))
        .await
        .assert_ok();

    let enrollment = Enrollment::first_where(Enrollment::user_id.eq(siswa.id) & Enrollment::course_id.eq(kursus.id))
        .await?
        .expect("grant harus membuat enrollment");

    // Audit grant: aktor admin, target enrollment pada course, meta userId/courseId.
    let grant = AuditLog::first_where(AuditLog::action.eq("enrollment.grant"))
        .await?
        .expect("audit grant harus tertulis");
    assert_eq!(grant.actor_id, Some(admin.id));
    assert_eq!(grant.actor_role, "admin");
    assert_eq!(grant.target_type.as_deref(), Some("enrollment"));
    assert_eq!(grant.target_id, Some(kursus.id.to_string()));
    assert_eq!(grant.meta["userId"].as_u64(), Some(siswa.id));
    assert_eq!(grant.meta["courseId"].as_u64(), Some(kursus.id));

    // Event pendaftaran diaudit sekali dengan aktor peserta dan target enrollment.
    let diikuti = AuditLog::first_where(AuditLog::action.eq("course.enrolled"))
        .await?
        .expect("event course.enrolled harus diaudit");
    assert_eq!(diikuti.actor_id, Some(siswa.id));
    assert_eq!(diikuti.actor_role, "student");
    assert_eq!(diikuti.target_type.as_deref(), Some("enrollment"));
    assert_eq!(diikuti.target_id, Some(enrollment.id.to_string()));
    assert_eq!(diikuti.meta["courseId"].as_u64(), Some(kursus.id));

    // Grant ulang pasangan yang sama mengembalikan enrollment lama: audit grant
    // tetap dicatat (perilaku lama), event pendaftaran tidak diulang.
    app.post("/api/admin/enrollments/grant")
        .with_cookies_from(&login_admin)
        .json(json!({ "user_id": siswa.id, "course_id": kursus.id }))
        .await
        .assert_ok();
    let jumlah_diikuti = AuditLog::query()
        .filter(AuditLog::action.eq("course.enrolled"))
        .count()
        .await?;
    let jumlah_grant = AuditLog::query()
        .filter(AuditLog::action.eq("enrollment.grant"))
        .count()
        .await?;
    assert_eq!(jumlah_diikuti, 1);
    assert_eq!(jumlah_grant, 2);

    Ok(())
}
