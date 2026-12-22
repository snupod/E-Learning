//! Feature test halaman web belajar (pola `tests/smoke_grup.rs`): tanpa
//! login dialihkan ke halaman masuk; login identitas membuka halaman
//! Inertia `Belajar/BelajarSaya` pada GET /belajar.

use std::sync::Arc;

use app::kernel::galat::Galat;
use app::kernel::kontrak::penyedia_transaksi::{DaftarTransaksiPeserta, PenyediaTransaksiPeserta, TransaksiPeserta};
use app::kernel::kontrak::penyimpan::MasaDepan;
use app::modules::belajar::models::{Certificate, Enrollment, LectureProgress};
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Course, Lecture, Quiz, QuizQuestion, Section};
use app::modules::pembayaran::domain::nomor_invoice;
use app::modules::pembayaran::models::{Invoice, Payment};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

/// Tiruan kontrak transaksi peserta: satu transaksi tetap yang memuat
/// `user_id` pemanggil, dipasang lewat `app.swap_as` agar halaman belajar
/// diuji tanpa modul pembayaran nyata.
struct PenyediaTransaksiUji;

impl PenyediaTransaksiPeserta for PenyediaTransaksiUji {
    fn daftar_transaksi_peserta<'a>(&'a self, user_id: u64) -> MasaDepan<'a, Result<DaftarTransaksiPeserta, Galat>> {
        Box::pin(async move {
            let created_at: jiff::Timestamp = "2026-12-20T10:00:00Z".parse().expect("cap waktu uji valid");
            Ok(DaftarTransaksiPeserta {
                total: 1,
                items: vec![TransaksiPeserta {
                    id: 99,
                    order_id: format!("order-tiruan-{user_id}"),
                    course_id: 7,
                    course_title: Some("Kursus Tiruan".to_owned()),
                    gross_amount: 42_000,
                    status: "settlement".to_owned(),
                    created_at,
                    invoice_number: Some("INV-TIRUAN".to_owned()),
                }],
            })
        })
    }
}

#[laravel::test]
async fn belajar_web_tanpa_login_redirect_lalu_terautentikasi_inertia(app: Application) -> laravel::Result<()> {
    // Tanpa login: Authenticate mengalihkan ke halaman masuk.
    app.get("/belajar").await.assert_redirect();

    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(&user);

    app.get("/belajar")
        .with_cookies_from(&login)
        .await
        .assert_inertia()
        .component("Belajar/BelajarSaya")
        .has("kursus")
        .has("sertifikat")
        .has("auth.user");

    Ok(())
}

#[laravel::test]
async fn belajar_web_sertifikat_tanpa_login_redirect(app: Application) {
    app.get("/sertifikat-saya").await.assert_redirect();
    app.get("/mentor/ulasan").await.assert_redirect();
}

#[laravel::test]
async fn admin_sertifikat_web_daftar_dan_guard(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let pemilik = create!(User::factory() { password: "password", is_active: true }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let kategori_id: Option<u64> = None;
    let kursus = create!(Course {
        title: "Kursus Sertifikat Uji",
        slug: format!("kursus-sertifikat-uji-{}", mentor.id),
        summary: "Ringkasan kursus sertifikat uji",
        description: "Deskripsi kursus sertifikat uji halaman admin.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: kategori_id,
        ..
    })
    .await?;
    create!(Certificate {
        code: "CERT-UJI-1",
        user_id: pemilik.id,
        course_id: kursus.id,
        mentor_id: mentor.id,
        issued_at: laravel::now(),
        ..
    })
    .await?;

    app.get("/admin/sertifikat")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Sertifikat")
        .has("daftar")
        .equals("daftar.total", 1)
        .first("daftar.items", |s| {
            s.equals("code", "CERT-UJI-1")
                .equals("holder_name", pemilik.name.clone())
                .equals("course_title", "Kursus Sertifikat Uji")
                .etc()
        })
        .etc();

    // Non-admin ditolak guard peran.
    app.get("/admin/sertifikat")
        .acting_as(&pemilik)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn sukses_pembayaran_invoice_tab_transaksi_kontrak_tiruan(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    app.swap_as(Arc::new(PenyediaTransaksiUji) as Arc<dyn PenyediaTransaksiPeserta>);

    app.get("/belajar")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Belajar/BelajarSaya")
        .equals("transaksi.total", 1)
        .first("transaksi.items", |t| {
            t.equals("order_id", format!("order-tiruan-{}", user.id))
                .equals("course_title", "Kursus Tiruan")
                .equals("gross_amount", 42_000)
                .equals("status", "settlement")
                .equals("invoice_number", "INV-TIRUAN")
                .etc()
        })
        .etc();

    Ok(())
}

#[laravel::test]
async fn alur_pembayaran_invoice_tab_transaksi_dan_pdf_pemilik_admin(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let pemilik = create!(User::factory() { password: "password", is_active: true }).await?;
    let lain = create!(User::factory() { password: "password", is_active: true }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let kursus = create!(Course {
        title: "Kursus Transaksi Uji",
        slug: format!("kursus-transaksi-uji-{}", mentor.id),
        summary: "Ringkasan kursus transaksi uji",
        description: "Deskripsi kursus transaksi uji.",
        price: 120_000,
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
    let order_id = format!("lms-{}-{}-1700000000000", kursus.id, pemilik.id);
    let pembayaran = create!(Payment {
        user_id: pemilik.id,
        course_id: kursus.id,
        mentor_id: mentor.id,
        order_id: order_id.clone(),
        gross_amount: 120_000,
        status: "settlement",
        settled_at: Some(laravel::now()),
        ..
    })
    .await?;
    create!(Invoice {
        order_id: order_id.clone(),
        number: nomor_invoice(&order_id),
        user_id: pemilik.id,
        buyer_name: pemilik.name.clone(),
        buyer_email: pemilik.email.clone(),
        item_title: kursus.title.clone(),
        amount: pembayaran.gross_amount,
        payment_type: "bank_transfer",
        paid_at: laravel::now(),
        email_retry_at: laravel::now(),
        ..
    })
    .await?;

    // Pemilik melihat transaksinya di tab Transaksi halaman /belajar.
    app.get("/belajar")
        .acting_as(&pemilik)
        .await
        .assert_inertia()
        .component("Belajar/BelajarSaya")
        .equals("transaksi.total", 1)
        .first("transaksi.items", |t| {
            t.equals("order_id", order_id.clone())
                .equals("course_title", "Kursus Transaksi Uji")
                .equals("gross_amount", 120_000)
                .equals("status", "settlement")
                .equals("invoice_number", nomor_invoice(&order_id))
                .etc()
        })
        .etc();

    // Pengguna lain tidak melihat transaksi pemilik.
    app.get("/belajar")
        .acting_as(&lain)
        .await
        .assert_inertia()
        .equals("transaksi.total", 0);

    // Invoice PDF: pemilik dan admin boleh, pengguna lain 404.
    let pdf = app
        .get(format!("/api/invoices/{order_id}/pdf"))
        .acting_as(&pemilik)
        .await;
    pdf.assert_ok().assert_header("content-type", "application/pdf");
    assert!(pdf.text().starts_with("%PDF"), "respons invoice harus PDF");

    app.get(format!("/api/invoices/{order_id}/pdf"))
        .acting_as(&admin)
        .await
        .assert_ok();

    app.get(format!("/api/invoices/{order_id}/pdf"))
        .acting_as(&lain)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn alur_learn_web_status_selesai_dan_tandai_selesai(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let kursus = create!(Course {
        title: "Kursus Learn Uji",
        slug: format!("kursus-learn-uji-{}", mentor.id),
        summary: "Ringkasan kursus learn uji",
        description: "Deskripsi kursus learn uji halaman belajar.",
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
    let alamat_learn = format!("/belajar/{}", kursus.id);
    let bab = create!(Section {
        title: "Bab Learn",
        order: 0,
        course_id: kursus.id,
        ..
    })
    .await?;
    let artikel = create!(Lecture {
        title: "Artikel Learn",
        lecture_type: "article",
        order: 0,
        course_id: kursus.id,
        section_id: bab.id,
        sub_section_id: None,
        ..
    })
    .await?;
    let berkas = create!(Lecture {
        title: "Berkas Learn",
        lecture_type: "file",
        order: 1,
        course_id: kursus.id,
        section_id: bab.id,
        sub_section_id: None,
        ..
    })
    .await?;
    let video = create!(Lecture {
        title: "Video Learn",
        lecture_type: "video",
        video_key: "video/learn-uji.mp4".to_owned(),
        duration_sec: 2,
        order: 2,
        course_id: kursus.id,
        section_id: bab.id,
        sub_section_id: None,
        ..
    })
    .await?;
    let enrollment = create!(Enrollment {
        user_id: siswa.id,
        course_id: kursus.id,
        ..
    })
    .await?;
    create!(LectureProgress {
        enrollment_id: enrollment.id,
        lecture_id: berkas.id,
        course_id: kursus.id,
        completed: true,
        completed_at: Some(laravel::now()),
        ..
    })
    .await?;

    // GET Learn membawa status selesai per item (lecture_ids laporan progres).
    app.get(format!("/belajar/{}", kursus.id))
        .acting_as(&siswa)
        .await
        .assert_inertia()
        .component("Belajar/Learn")
        .equals("progres.done", 1)
        .equals("terdaftar", true)
        .satisfies("selesai", |ids: Vec<u64>| ids == vec![berkas.id])
        .has("positions");

    // Tombol selesai sidebar: artikel ditandai lewat rute web, kembali ke halaman
    // dengan flash sukses dan prop selesai yang sudah memuat artikel.
    app.post(format!("/belajar/{}/lectures/{}/selesai", kursus.id, artikel.id))
        .from(alamat_learn.as_str())
        .acting_as(&siswa)
        .follow_redirects()
        .await
        .assert_ok()
        .assert_inertia()
        .component("Belajar/Learn")
        .equals("flash.success", "Materi ditandai selesai.")
        .satisfies("selesai", |ids: Vec<u64>| {
            ids.contains(&artikel.id) && ids.contains(&berkas.id)
        });

    let baris_artikel = LectureProgress::first_where(
        LectureProgress::enrollment_id.eq(enrollment.id) & LectureProgress::lecture_id.eq(artikel.id),
    )
    .await?
    .expect("progres artikel harus tersimpan setelah ditandai selesai");
    assert!(baris_artikel.completed);

    // Video yang belum ditonton tetap ditolak: anti-cheat posisi video tidak dilonggarkan.
    app.post(format!("/belajar/{}/lectures/{}/selesai", kursus.id, video.id))
        .from(alamat_learn.as_str())
        .acting_as(&siswa)
        .follow_redirects()
        .await
        .assert_ok()
        .assert_inertia()
        .equals("flash.error", "Tonton video dari awal sampai akhir terlebih dahulu");
    let baris_video = LectureProgress::first_where(
        LectureProgress::enrollment_id.eq(enrollment.id) & LectureProgress::lecture_id.eq(video.id),
    )
    .await?;
    assert!(baris_video.is_none_or(|b| !b.completed));

    Ok(())
}

#[laravel::test]
async fn alur_learn_web_ringkasan_kuis_percobaan_terakhir(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let kursus = create!(Course {
        title: "Kursus Ringkasan Kuis",
        slug: format!("kursus-ringkasan-kuis-{}", mentor.id),
        summary: "Ringkasan kursus ringkasan kuis",
        description: "Deskripsi kursus ringkasan kuis halaman belajar.",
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
    let bab = create!(Section {
        title: "Bab Kuis",
        order: 0,
        course_id: kursus.id,
        ..
    })
    .await?;
    let kuis_item = create!(Lecture {
        title: "Kuis Ringkasan",
        lecture_type: "quiz",
        order: 0,
        course_id: kursus.id,
        section_id: bab.id,
        sub_section_id: None,
        ..
    })
    .await?;
    let kuis = create!(Quiz {
        pass_score: 70,
        max_attempts: 3,
        show_answers: true,
        lecture_id: kuis_item.id,
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Soal pertama?",
        question_type: "mcq",
        options: Some(Json(vec!["A".to_owned(), "B".to_owned()])),
        answer_index: Some(1),
        order: 0,
        quiz_id: kuis.id,
    })
    .await?;
    create!(QuizQuestion {
        prompt: "Soal kedua?",
        question_type: "mcq",
        options: Some(Json(vec!["C".to_owned(), "D".to_owned()])),
        answer_index: Some(0),
        order: 1,
        quiz_id: kuis.id,
    })
    .await?;
    create!(Enrollment {
        user_id: siswa.id,
        course_id: kursus.id,
        ..
    })
    .await?;

    let alamat = format!("/belajar/{}", kursus.id);

    // Percobaan pertama satu benar satu salah: ringkasan membawa skor percobaan
    // terakhir, kunci per soal (show_answers), dan jawaban siswa tersimpan.
    app.post(format!("/belajar/{}/lectures/{}/quiz-attempt", kursus.id, kuis_item.id))
        .from(alamat.as_str())
        .acting_as(&siswa)
        .json(json!({ "answers": [0, 0] }))
        .follow_redirects()
        .await
        .assert_ok()
        .assert_inertia()
        .component("Belajar/Learn")
        .equals("lecture.quiz.percobaan_terakhir.score", 50)
        .equals("lecture.quiz.percobaan_terakhir.correct", 1)
        .equals("lecture.quiz.percobaan_terakhir.total", 2)
        .first("lecture.quiz.percobaan_terakhir.review", |r| {
            r.equals("index", 0)
                .equals("correct", false)
                .equals("correct_index", 1)
                .etc()
        })
        .satisfies(
            "lecture.quiz.percobaan_terakhir.answers",
            |jawaban: Vec<serde_json::Value>| jawaban == vec![json!(0), json!(0)],
        );

    // Percobaan kedua benar semua: skor terakhir dan status lulus ikut tampil.
    app.post(format!("/belajar/{}/lectures/{}/quiz-attempt", kursus.id, kuis_item.id))
        .from(alamat.as_str())
        .acting_as(&siswa)
        .json(json!({ "answers": [1, 0] }))
        .follow_redirects()
        .await
        .assert_ok()
        .assert_inertia()
        .component("Belajar/Learn")
        .equals("lecture.quiz.passed", true)
        .equals("lecture.quiz.percobaan_terakhir.score", 100)
        .equals("lecture.quiz.percobaan_terakhir.correct", 2)
        .equals("lecture.quiz.percobaan_terakhir.passed", true);

    Ok(())
}
