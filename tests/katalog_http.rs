//! HTTP feature test (JSON) modul katalog: publik, alur mentor sampai
//! approve admin, kupon, kategori admin, dan artikel. Sesi memakai login
//! identitas sungguhan (cookie dibawa ke grup api, pola `smoke_grup.rs`).

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Category, Course, Lecture, Section};
use laravel::db::Json;
use laravel::model::create;
use laravel::queue;
use laravel::testing::TestResponse;
use laravel::testing::prelude::*;

async fn masuk(app: &Application, user: &User) -> TestResponse {
    let login = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;
    login.assert_ok();
    login
}

fn deskripsi_panjang() -> String {
    "Deskripsi kursus uji HTTP ini menjelaskan materi secara lengkap dan runtut untuk peserta. ".repeat(3)
}

async fn kategori_uji(mentor_id: u64, label: &str) -> laravel::Result<Category> {
    create!(Category {
        name: format!("Kategori {label}"),
        slug: format!("kategori-{label}-{}", mentor_id),
        description: format!("Kategori uji {label}"),
    })
    .await
}

#[laravel::test]
async fn sukses_katalog_publik_list_filter_search_dan_detail_slug(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let kategori = kategori_uji(mentor.id, "publik").await?;
    let slug = format!("rust-dasar-uji-{}", mentor.id);
    create!(Course {
        title: "Rust Dasar Uji",
        slug: slug.clone(),
        summary: "Belajar Rust dari nol secara runtut",
        description: deskripsi_panjang(),
        price: 50_000,
        difficulty: "beginner",
        language: "id",
        learnings: Json(vec!["Sintaks dasar Rust".to_owned()]),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: kategori.id,
        ..
    })
    .await?;

    // List publik + filter search (q cocok judul).
    app.get("/api/courses?q=Rust+Dasar")
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("data.0.title", "Rust Dasar Uji")
        .assert_json_path("data.0.slug", slug.as_str());

    // Search tak cocok: kosong, bukan galat.
    app.get("/api/courses?q=ZzzTidakAdaKursusIni")
        .await
        .assert_ok()
        .assert_json_path("total", 0);

    // Detail berdasarkan slug.
    app.get(format!("/api/courses/{slug}"))
        .await
        .assert_ok()
        .assert_json_path("course.title", "Rust Dasar Uji")
        .assert_json_path("course.slug", slug.as_str())
        .assert_json_path("course.status", "published");

    Ok(())
}

#[laravel::test]
async fn alur_katalog_mentor_buat_kurikulum_kuis_submit_admin_approve_tampil_publik(
    app: Application,
) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let kategori = kategori_uji(mentor.id, "alur").await?;
    let mentor_login = masuk(&app, &mentor).await;
    let admin_login = masuk(&app, &admin).await;

    // Mentor membuat kursus (thumbnail terisi agar checklist lengkap).
    let buat = app
        .post("/api/mentor/courses")
        .with_cookies_from(&mentor_login)
        .json(json!({
            "title": "Kursus Alur Uji HTTP",
            "category_id": kategori.id,
            "summary": "Ringkasan kursus alur uji HTTP yang runtut",
            "description": deskripsi_panjang(),
            "price": 75_000,
            "difficulty": "beginner",
            "language": "id",
            "learnings": ["Dasar Rust", "HTTP API"],
            "requirements": ["Komputer dan internet"],
            "thumbnail_key": "thumb/alur-uji.jpg",
        }))
        .await;
    buat.assert_ok()
        .assert_json_path("course.title", "Kursus Alur Uji HTTP");
    let course_id = buat.json()["course"]["id"].as_u64().expect("course.id wajib ada");
    let slug = buat.json()["course"]["slug"]
        .as_str()
        .expect("course.slug wajib ada")
        .to_owned();

    // Tambah section.
    let section = app
        .post(format!("/api/mentor/courses/{course_id}/sections"))
        .with_cookies_from(&mentor_login)
        .json(json!({ "title": "Bab Pembuka" }))
        .await;
    section.assert_ok().assert_json_path("title", "Bab Pembuka");
    let section_id = section.json()["id"].as_u64().expect("section.id wajib ada");

    // Tambah lecture video berisi video_key.
    let video = app
        .post(format!("/api/mentor/courses/sections/{section_id}/lectures"))
        .with_cookies_from(&mentor_login)
        .json(json!({
            "title": "Video Pembuka",
            "type": "video",
            "video_key": "video/pembuka.mp4",
            "duration_sec": 120,
        }))
        .await;
    video.assert_ok().assert_json_path("title", "Video Pembuka");

    // Tambah lecture quiz, lalu lengkapi kuisnya lewat endpoint kuis.
    let kuis_lecture = app
        .post(format!("/api/mentor/courses/sections/{section_id}/lectures"))
        .with_cookies_from(&mentor_login)
        .json(json!({ "title": "Kuis Penutup Bab", "type": "quiz" }))
        .await;
    kuis_lecture.assert_ok();
    let quiz_lecture_id = kuis_lecture.json()["id"].as_u64().expect("lecture.id wajib ada");

    app.post(format!("/api/mentor/courses/lectures/{quiz_lecture_id}/quiz"))
        .with_cookies_from(&mentor_login)
        .json(json!({
            "pass_score": 70,
            "max_attempts": 3,
            "show_answers": true,
            "questions": [{
                "prompt": "Apa fungsi kata kunci fn di Rust?",
                "type": "mcq",
                "options": ["Mendefinisikan fungsi", "Mengakhiri program"],
                "answer_index": 0,
            }],
        }))
        .await
        .assert_ok()
        .assert_json_path("type", "quiz");

    // Tambah tugas pilihan ganda bermuatan soal: item kelengkapan tugas/kuis latihan.
    app.post(format!("/api/mentor/courses/{course_id}/assignments"))
        .with_cookies_from(&mentor_login)
        .json(json!({
            "title": "Latihan Pilihan Ganda",
            "instructions": "Kerjakan latihan berikut dengan teliti",
            "type": "mcq",
            "section_id": section_id,
            "questions": [{
                "prompt": "Berapa hasil dua tambah dua?",
                "options": ["4", "5"],
                "correct_index": 0,
            }],
        }))
        .await
        .assert_ok();

    // Checklist kelengkapan harus siap sebelum submit.
    app.get(format!("/api/mentor/courses/{course_id}/completeness"))
        .with_cookies_from(&mentor_login)
        .await
        .assert_ok()
        .assert_json_path("ready", true);

    // Submit review oleh mentor.
    app.post(format!("/api/mentor/courses/{course_id}/submit"))
        .with_cookies_from(&mentor_login)
        .await
        .assert_ok()
        .assert_json_path("status", "pending_review");

    // Belum approve: publik belum melihatnya.
    app.get(format!("/api/courses/{slug}")).await.assert_not_found();

    // Admin approve.
    app.post(format!("/api/admin/courses/{course_id}/approve"))
        .with_cookies_from(&admin_login)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_has("courses", json!({ "id": course_id, "status": "published" }))
        .await;

    // Publik kini melihat detail published beserta kurikulumnya.
    app.get(format!("/api/courses/{slug}"))
        .await
        .assert_ok()
        .assert_json_path("course.title", "Kursus Alur Uji HTTP")
        .assert_json_path("course.status", "published")
        .assert_json_path("curriculum.0.title", "Bab Pembuka")
        .assert_see("Video Pembuka")
        .assert_see("Kuis Penutup Bab");

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_mentor_buat_kupon_dan_validasi_pakai(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let mentor_lain = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kategori = kategori_uji(mentor.id, "kupon").await?;
    let mentor_login = masuk(&app, &mentor).await;

    let course = create!(Course {
        title: "Kursus Kupon Uji",
        slug: format!("kursus-kupon-uji-{}", mentor.id),
        summary: "Ringkasan kursus kupon uji",
        description: deskripsi_panjang(),
        price: 100_000,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "draft",
        mentor_id: mentor.id,
        category_id: kategori.id,
        ..
    })
    .await?;
    let course_lain = create!(Course {
        title: "Kursus Mentor Lain",
        slug: format!("kursus-mentor-lain-{}", mentor_lain.id),
        summary: "Ringkasan kursus mentor lain",
        description: deskripsi_panjang(),
        price: 100_000,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "draft",
        mentor_id: mentor_lain.id,
        category_id: kategori.id,
        ..
    })
    .await?;

    // Mentor membuat kupon persen untuk kursusnya sendiri.
    let buat = app
        .post("/api/mentor/coupons")
        .with_cookies_from(&mentor_login)
        .json(json!({
            "code": "hemat10",
            "discount_type": "percent",
            "discount_value": 10,
            "max_uses": 0,
            "course_ids": [course.id],
        }))
        .await;
    buat.assert_ok()
        .assert_json_path("code", "HEMAT10")
        .assert_json_path("mentor_id", mentor.id)
        .assert_json_path("course_ids.0", course.id);
    app.assert_database_has("coupons", json!({ "code": "HEMAT10", "mentor_id": mentor.id }))
        .await;

    // Validasi pakai (actions katalog, jalur yang dipakai checkout pembayaran):
    // diskon 10% dari 100.000 = 10.000.
    let hasil = app::modules::katalog::actions::validasi_kupon_untuk_beli("hemat10", 100_000, Some(course.id))
        .await
        .expect("kupon untuk kursus sendiri harus valid");
    assert_eq!(hasil.potongan, 10_000);
    assert_eq!(hasil.harga_akhir, 90_000);

    // Kupon tidak berlaku untuk kursus mentor lain.
    let ditolak =
        app::modules::katalog::actions::validasi_kupon_untuk_beli("HEMAT10", 100_000, Some(course_lain.id)).await;
    assert!(ditolak.is_err(), "kupon harus ditolak untuk kursus di luar cakupan");

    // Tandai terpakai menaikkan used_count.
    app::modules::katalog::actions::tandai_kupon_terpakai("hemat10")
        .await
        .expect("menandai kupon terpakai harus sukses");
    app.assert_database_has("coupons", json!({ "code": "HEMAT10", "used_count": 1 }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_admin_kategori_crud(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let admin_login = masuk(&app, &admin).await;

    let buat = app
        .post("/api/admin/categories")
        .with_cookies_from(&admin_login)
        .json(json!({ "name": "Kategori HTTP Uji", "description": "Kategori buatan tes HTTP" }))
        .await;
    buat.assert_ok()
        .assert_json_path("name", "Kategori HTTP Uji")
        .assert_json_path("slug", "kategori-http-uji");
    let category_id = buat.json()["id"].as_u64().expect("category.id wajib ada");

    app.patch(format!("/api/admin/categories/{category_id}"))
        .with_cookies_from(&admin_login)
        .json(json!({ "name": "Kategori HTTP Baru", "description": "Deskripsi diperbarui" }))
        .await
        .assert_ok()
        .assert_json_path("name", "Kategori HTTP Baru")
        .assert_json_path("slug", "kategori-http-baru");

    app.get("/api/categories")
        .await
        .assert_ok()
        .assert_see("Kategori HTTP Baru");

    app.delete(format!("/api/admin/categories/{category_id}"))
        .with_cookies_from(&admin_login)
        .await
        .assert_ok()
        .assert_json_path("success", true);

    app.get("/api/categories")
        .await
        .assert_ok()
        .assert_dont_see("Kategori HTTP Baru");
    app.assert_database_missing("categories", json!({ "id": category_id }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_artikel_draft_tak_tampil_lalu_publish_tampil(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let admin_login = masuk(&app, &admin).await;

    let buat = app
        .post("/api/admin/articles")
        .with_cookies_from(&admin_login)
        .json(json!({
            "title": "Artikel Uji HTTP",
            "excerpt": "Ringkasan artikel uji",
            "content": "Isi artikel uji HTTP yang lengkap.",
            "status": "draft",
        }))
        .await;
    buat.assert_ok()
        .assert_json_path("title", "Artikel Uji HTTP")
        .assert_json_path("status", "draft");
    let article_id = buat.json()["id"].as_u64().expect("article.id wajib ada");
    let slug = buat.json()["slug"].as_str().expect("article.slug wajib ada").to_owned();

    // Draft tidak tampil di publik: detail 404 dan list tidak memuatnya.
    app.get(format!("/api/articles/{slug}"))
        .await
        .assert_not_found()
        .assert_see("Artikel tidak ditemukan");
    app.get("/api/articles")
        .await
        .assert_ok()
        .assert_dont_see("Artikel Uji HTTP");

    // Publish lewat PATCH admin.
    app.patch(format!("/api/admin/articles/{article_id}"))
        .with_cookies_from(&admin_login)
        .json(json!({ "status": "published" }))
        .await
        .assert_ok()
        .assert_json_path("status", "published");

    // Kini tampil publik.
    app.get(format!("/api/articles/{slug}"))
        .await
        .assert_ok()
        .assert_json_path("title", "Artikel Uji HTTP")
        .assert_see("Isi artikel uji HTTP yang lengkap.");
    app.get("/api/articles")
        .await
        .assert_ok()
        .assert_see("Artikel Uji HTTP");

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_artikel_admin_bukan_penulis_tetap_boleh_ubah_hapus(app: Application) -> laravel::Result<()> {
    let penulis = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let admin_lain = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let login_penulis = masuk(&app, &penulis).await;
    let login_lain = masuk(&app, &admin_lain).await;

    let buat = app
        .post("/api/admin/articles")
        .with_cookies_from(&login_penulis)
        .json(json!({
            "title": "Artikel Milik Admin Lain",
            "content": "Isi artikel milik admin lain yang lengkap.",
        }))
        .await;
    buat.assert_ok();
    let article_id = buat.json()["id"].as_u64().expect("article.id wajib ada");

    // ArticlePolicy hanya mengizinkan penulis, tetapi rute admin dijaga peran
    // dan admin tetap dilewatkan policy (paritas hak admin lama).
    app.patch(format!("/api/admin/articles/{article_id}"))
        .with_cookies_from(&login_lain)
        .json(json!({ "status": "published" }))
        .await
        .assert_ok()
        .assert_json_path("status", "published");
    app.delete(format!("/api/admin/articles/{article_id}"))
        .with_cookies_from(&login_lain)
        .await
        .assert_ok();
    app.assert_database_missing("articles", json!({ "id": article_id }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_artikel_penulis_bisa_buat_ubah_hapus(app: Application) -> laravel::Result<()> {
    let penulis = create!(User::factory() { password: "password", is_active: true, role: Role::Writer }).await?;
    let login = masuk(&app, &penulis).await;

    let buat = app
        .post("/api/admin/articles")
        .with_cookies_from(&login)
        .json(json!({
            "title": "Artikel Penulis Baru",
            "content": "Isi artikel penulis baru yang lengkap.",
        }))
        .await;
    buat.assert_ok().assert_json_path("title", "Artikel Penulis Baru");
    let article_id = buat.json()["id"].as_u64().expect("article.id wajib ada");

    app.get("/api/admin/articles")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_see("Artikel Penulis Baru");

    app.patch(format!("/api/admin/articles/{article_id}"))
        .with_cookies_from(&login)
        .json(json!({ "status": "published" }))
        .await
        .assert_ok()
        .assert_json_path("status", "published");

    app.delete(format!("/api/admin/articles/{article_id}"))
        .with_cookies_from(&login)
        .await
        .assert_ok();

    app.assert_database_missing("articles", json!({ "id": article_id }))
        .await;

    Ok(())
}

#[laravel::test]
async fn gagal_katalog_tanpa_sesi_validasi_dan_slug_404(app: Application) -> laravel::Result<()> {
    // Rute mentor/admin grup api tanpa sesi: 401.
    app.get("/api/mentor/courses").await.assert_unauthorized();
    app.post("/api/admin/categories")
        .json(json!({ "name": "Kategori Tanpa Sesi" }))
        .await
        .assert_unauthorized();

    // Slug tak ada: 404.
    app.get("/api/courses/tidak-ada-slug-uji-xyz")
        .await
        .assert_not_found()
        .assert_see("Course tidak ditemukan");

    // Validasi buat kursus: judul terlalu pendek, kategori tak ada, field wajib kosong.
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let mentor_login = masuk(&app, &mentor).await;
    app.post("/api/mentor/courses")
        .with_cookies_from(&mentor_login)
        .json(json!({ "title": "ab", "category_id": 999_999, "price": 0 }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["title", "category_id", "summary", "description"]);

    Ok(())
}

async fn kursus_uji(mentor_id: u64, kategori_id: Option<u64>, label: &str, status: &str) -> laravel::Result<Course> {
    create!(Course {
        title: format!("Kursus {label}"),
        slug: format!("kursus-{label}-{mentor_id}"),
        summary: format!("Ringkasan kursus {label}"),
        description: deskripsi_panjang(),
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status,
        mentor_id,
        category_id: kategori_id,
        ..
    })
    .await
}

#[allow(clippy::too_many_arguments)]
async fn kursus_saring(
    mentor_id: u64,
    label: &str,
    kategori_id: u64,
    harga: i64,
    tingkat: &str,
    bahasa: &str,
    unggulan: bool,
    siswa: i64,
) -> laravel::Result<Course> {
    create!(Course {
        title: format!("Kursus Saring {label}"),
        slug: format!("saring-{label}-{mentor_id}"),
        summary: format!("Ringkasan saring {label}"),
        description: deskripsi_panjang(),
        price: harga,
        difficulty: tingkat,
        language: bahasa,
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        featured: unggulan,
        students_count: siswa,
        mentor_id,
        category_id: Some(kategori_id),
        ..
    })
    .await
}

#[laravel::test]
async fn sukses_katalog_mentor_ubah_dan_hapus_kursus_miliknya_sendiri(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let mentor_lain = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kategori = kategori_uji(mentor.id, "ubah").await?;
    let course = kursus_uji(mentor.id, Some(kategori.id), "ubah", "draft").await?;
    let login = masuk(&app, &mentor).await;
    let login_lain = masuk(&app, &mentor_lain).await;

    // Ubah: judul baru ikut mengubah slug, harga tersimpan.
    app.patch(format!("/api/mentor/courses/{}", course.id))
        .with_cookies_from(&login)
        .json(json!({ "title": "Judul Kursus Diperbarui", "price": 25_000 }))
        .await
        .assert_ok()
        .assert_json_path("course.title", "Judul Kursus Diperbarui")
        .assert_json_path("course.slug", "judul-kursus-diperbarui")
        .assert_json_path("course.price", 25_000);
    app.assert_database_has(
        "courses",
        json!({ "id": course.id, "price": 25_000, "slug": "judul-kursus-diperbarui" }),
    )
    .await;

    // Mentor lain tidak boleh mengubah/menghapus kursus ini (403, bukan 404:
    // pelaku bukan admin, kepemilikan diperiksa setelah baris ada).
    app.patch(format!("/api/mentor/courses/{}", course.id))
        .with_cookies_from(&login_lain)
        .json(json!({ "title": "Coba Ambil Alih" }))
        .await
        .assert_forbidden();
    app.delete(format!("/api/mentor/courses/{}", course.id))
        .with_cookies_from(&login_lain)
        .await
        .assert_forbidden();

    // Pemilik menghapus: baris hilang.
    app.delete(format!("/api/mentor/courses/{}", course.id))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_missing("courses", json!({ "id": course.id })).await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_transisi_unpublish_arsip_batal_lalu_duplikat(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kategori = kategori_uji(mentor.id, "transisi").await?;
    let course = kursus_uji(mentor.id, Some(kategori.id), "transisi", "published").await?;
    let login = masuk(&app, &mentor).await;

    // Published -> draft; mengulang transisi yang sama ditolak 422.
    app.post(format!("/api/mentor/courses/{}/unpublish", course.id))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("status", "draft");
    app.post(format!("/api/mentor/courses/{}/unpublish", course.id))
        .with_cookies_from(&login)
        .await
        .assert_status(422);

    // Draft -> arsip (status asal diingat) -> batal arsip kembali draft.
    app.post(format!("/api/mentor/courses/{}/archive", course.id))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("status", "archived");
    app.post(format!("/api/mentor/courses/{}/archive", course.id))
        .with_cookies_from(&login)
        .await
        .assert_status(422);
    app.post(format!("/api/mentor/courses/{}/unarchive", course.id))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("status", "draft");

    // Duplikat: kursus baru milik mentor yang sama, status draft, id berbeda.
    let salinan = app
        .post(format!("/api/mentor/courses/{}/duplicate", course.id))
        .with_cookies_from(&login)
        .await;
    salinan.assert_ok().assert_json_path("status", "draft");
    let salinan_id = salinan.json()["id"].as_u64().expect("duplikat wajib membawa id");
    assert_ne!(salinan_id, course.id);
    app.assert_database_has(
        "courses",
        json!({ "id": salinan_id, "mentor_id": mentor.id, "status": "draft" }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_admin_tolak_lalu_tandai_unggulan(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let kategori = kategori_uji(mentor.id, "admin").await?;
    let course = kursus_uji(mentor.id, Some(kategori.id), "admin", "pending_review").await?;
    let login_admin = masuk(&app, &admin).await;

    // Catatan penolakan wajib dan minimal 5 karakter.
    app.post(format!("/api/admin/courses/{}/reject", course.id))
        .with_cookies_from(&login_admin)
        .json(json!({ "note": "x" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["note"]);

    app.post(format!("/api/admin/courses/{}/reject", course.id))
        .with_cookies_from(&login_admin)
        .json(json!({ "note": "Perbaiki deskripsi kursus" }))
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_has(
        "courses",
        json!({ "id": course.id, "status": "rejected", "rejection_note": "Perbaiki deskripsi kursus" }),
    )
    .await;

    app.post(format!("/api/admin/courses/{}/featured", course.id))
        .with_cookies_from(&login_admin)
        .json(json!({ "featured": true }))
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_has("courses", json!({ "id": course.id, "featured": true }))
        .await;

    // Non-admin ditolak guard peran.
    app.post(format!("/api/admin/courses/{}/featured", course.id))
        .acting_as(&mentor)
        .json(json!({ "featured": false }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_kurikulum_subsection_lecture_ubah_dan_hapus(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kategori = kategori_uji(mentor.id, "kurikulum").await?;
    let course = kursus_uji(mentor.id, Some(kategori.id), "kurikulum", "draft").await?;
    let login = masuk(&app, &mentor).await;
    let section = app
        .post(format!("/api/mentor/courses/{}/sections", course.id))
        .with_cookies_from(&login)
        .json(json!({ "title": "Bab Kurikulum" }))
        .await;
    section.assert_ok();
    let section_id = section.json()["id"].as_u64().expect("section.id wajib ada");

    // Sub-bab: buat, ubah judul.
    let sub = app
        .post(format!("/api/mentor/courses/sections/{section_id}/subsections"))
        .with_cookies_from(&login)
        .json(json!({ "title": "Sub Bab Awal" }))
        .await;
    sub.assert_ok().assert_json_path("title", "Sub Bab Awal");
    let sub_id = sub.json()["id"].as_u64().expect("subsection.id wajib ada");
    app.patch(format!("/api/mentor/courses/subsections/{sub_id}"))
        .with_cookies_from(&login)
        .json(json!({ "title": "Sub Bab Diubah" }))
        .await
        .assert_ok()
        .assert_json_path("title", "Sub Bab Diubah");

    // Lecture di dalam sub-bab, lalu diubah.
    let lecture = app
        .post(format!("/api/mentor/courses/sections/{section_id}/lectures"))
        .with_cookies_from(&login)
        .json(json!({
            "title": "Materi Sub Bab",
            "type": "article",
            "sub_section_id": sub_id,
            "content_body": "Isi materi di sub bab.",
        }))
        .await;
    lecture.assert_ok().assert_json_path("sub_section_id", sub_id);
    let lecture_id = lecture.json()["id"].as_u64().expect("lecture.id wajib ada");
    app.patch(format!("/api/mentor/courses/lectures/{lecture_id}"))
        .with_cookies_from(&login)
        .json(json!({ "title": "Materi Diubah", "is_preview": true }))
        .await
        .assert_ok()
        .assert_json_path("title", "Materi Diubah");

    // Hapus sub-bab: lecture tetap ada, turun ke posisi langsung di bab.
    app.delete(format!("/api/mentor/courses/subsections/{sub_id}"))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_missing("sub_sections", json!({ "id": sub_id }))
        .await;
    app.assert_database_has("lectures", json!({ "id": lecture_id, "sub_section_id": null }))
        .await;

    // Hapus lecture lalu section.
    app.delete(format!("/api/mentor/courses/lectures/{lecture_id}"))
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.assert_database_missing("lectures", json!({ "id": lecture_id }))
        .await;
    app.patch(format!("/api/mentor/courses/sections/{section_id}"))
        .with_cookies_from(&login)
        .json(json!({ "title": "Bab Diubah" }))
        .await
        .assert_ok()
        .assert_json_path("title", "Bab Diubah");
    app.delete(format!("/api/mentor/courses/sections/{section_id}"))
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.assert_database_missing("sections", json!({ "id": section_id }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_pratinjau_lecture_publik_hanya_yang_preview(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kategori = kategori_uji(mentor.id, "pratinjau").await?;
    let course = kursus_uji(mentor.id, Some(kategori.id), "pratinjau", "published").await?;
    let section = create!(Section {
        title: "Bab Pratinjau",
        order: 0,
        course_id: course.id
    })
    .await?;
    let video = create!(Lecture {
        title: "Video Pratinjau",
        lecture_type: "video",
        video_key: "video/pratinjau.mp4",
        is_preview: true,
        order: 0,
        course_id: course.id,
        section_id: section.id,
        ..
    })
    .await?;
    let terkunci = create!(Lecture {
        title: "Video Terkunci",
        lecture_type: "video",
        video_key: "video/terkunci.mp4",
        is_preview: false,
        order: 1,
        course_id: course.id,
        section_id: section.id,
        ..
    })
    .await?;

    app.get(format!("/api/courses/{}/lectures/{}/preview", course.slug, video.id))
        .await
        .assert_ok()
        .assert_json_path("title", "Video Pratinjau")
        .assert_json_path("lecture_type", "video")
        .assert_json_path("video_key", "video/pratinjau.mp4");

    // Bukan preview: 404 walau kursus terbit.
    app.get(format!("/api/courses/{}/lectures/{}/preview", course.slug, terkunci.id))
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_template_sertifikat_dan_pesan_kursus(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kategori = kategori_uji(mentor.id, "template").await?;
    let course = kursus_uji(mentor.id, Some(kategori.id), "template", "draft").await?;
    let login = masuk(&app, &mentor).await;

    // Pesan bawaan kosong, lalu disimpan.
    app.get(format!("/api/mentor/courses/{}/messages", course.id))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("welcomeMessage", "")
        .assert_json_path("congratsMessage", "");
    app.patch(format!("/api/mentor/courses/{}/messages", course.id))
        .with_cookies_from(&login)
        .json(json!({ "welcome_message": "Selamat datang di kursus", "congrats_message": "Selamat telah lulus" }))
        .await
        .assert_ok()
        .assert_json_path("welcomeMessage", "Selamat datang di kursus")
        .assert_json_path("congratsMessage", "Selamat telah lulus");
    app.assert_database_has(
        "courses",
        json!({ "id": course.id, "welcome_message": "Selamat datang di kursus", "congrats_message": "Selamat telah lulus" }),
    )
    .await;

    // Template sertifikat: pasang lalu hapus.
    app.put(format!("/api/mentor/courses/{}/certificate-template", course.id))
        .with_cookies_from(&login)
        .json(json!({
            "image_key": "cert/template-uji.png",
            "name_x": 12.5,
            "name_y": 24.0,
            "code_x": 12.5,
            "code_y": 30.0,
            "name_font_size": 32.0,
            "code_font_size": 14.0,
        }))
        .await
        .assert_ok()
        .assert_json_path("certificate_template.image_key", "cert/template-uji.png")
        .assert_json_path("certificate_template.name_pos.x", 12.5);
    app.get(format!("/api/mentor/courses/{}", course.id))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("course.certificate_template.image_key", "cert/template-uji.png");

    app.delete(format!("/api/mentor/courses/{}/certificate-template", course.id))
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("certificate_template", serde_json::Value::Null);
    app.assert_database_has("courses", json!({ "id": course.id, "cert_image_key": null }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_kupon_mentor_dan_admin_http(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let mentor_lain = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let kategori = kategori_uji(mentor.id, "kupon-http").await?;
    let course = kursus_uji(mentor.id, Some(kategori.id), "kupon-http", "draft").await?;
    let login = masuk(&app, &mentor).await;
    let login_lain = masuk(&app, &mentor_lain).await;
    let login_admin = masuk(&app, &admin).await;

    let buat = app
        .post("/api/mentor/coupons")
        .with_cookies_from(&login)
        .json(json!({
            "code": "kuponhttp",
            "discount_type": "fixed",
            "discount_value": 10_000,
            "course_ids": [course.id],
        }))
        .await;
    buat.assert_ok().assert_json_path("code", "KUPONHTTP");
    let coupon_id = buat.json()["id"].as_u64().expect("coupon.id wajib ada");

    // Kode sama tidak boleh dibuat dua kali.
    app.post("/api/mentor/coupons")
        .with_cookies_from(&login)
        .json(json!({ "code": "KUPONHTTP", "discount_type": "fixed", "discount_value": 5_000 }))
        .await
        .assert_status(409);

    app.get("/api/mentor/coupons")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("items.0.id", coupon_id);

    // Mentor lain tidak boleh mengubah kupon ini.
    app.patch(format!("/api/mentor/coupons/{coupon_id}"))
        .with_cookies_from(&login_lain)
        .json(json!({ "discount_value": 20_000 }))
        .await
        .assert_forbidden();

    app.patch(format!("/api/mentor/coupons/{coupon_id}"))
        .with_cookies_from(&login)
        .json(json!({ "discount_value": 20_000, "is_active": false }))
        .await
        .assert_ok()
        .assert_json_path("discount_value", 20_000)
        .assert_json_path("is_active", false);

    // Admin melihat semua dan bisa mengubah/menghapus.
    app.get("/api/admin/coupons")
        .with_cookies_from(&login_admin)
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("items.0.id", coupon_id);
    app.patch(format!("/api/admin/coupons/{coupon_id}"))
        .with_cookies_from(&login_admin)
        .json(json!({ "discount_value": 15_000 }))
        .await
        .assert_ok()
        .assert_json_path("discount_value", 15_000);
    app.delete(format!("/api/admin/coupons/{coupon_id}"))
        .with_cookies_from(&login_admin)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_missing("coupons", json!({ "id": coupon_id })).await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_admin_hapus_artikel_dan_kategori_duplikat_409(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let login_admin = masuk(&app, &admin).await;

    let artikel = app
        .post("/api/admin/articles")
        .with_cookies_from(&login_admin)
        .json(json!({
            "title": "Artikel Akan Dihapus",
            "content": "Isi artikel yang akan dihapus.",
            "status": "published",
        }))
        .await;
    artikel.assert_ok();
    let article_id = artikel.json()["id"].as_u64().expect("article.id wajib ada");
    let slug = artikel.json()["slug"]
        .as_str()
        .expect("article.slug wajib ada")
        .to_owned();

    app.delete(format!("/api/admin/articles/{article_id}"))
        .with_cookies_from(&login_admin)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.get(format!("/api/articles/{slug}")).await.assert_not_found();
    app.assert_database_missing("articles", json!({ "id": article_id }))
        .await;

    // Kategori: nama serupa kedua kali -> 409.
    app.post("/api/admin/categories")
        .with_cookies_from(&login_admin)
        .json(json!({ "name": "Kategori Kembar" }))
        .await
        .assert_ok();
    app.post("/api/admin/categories")
        .with_cookies_from(&login_admin)
        .json(json!({ "name": "Kategori Kembar" }))
        .await
        .assert_status(409);

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_saringan_list_publik_kategori_gratis_unggulan_tingkat_bahasa_sort(
    app: Application,
) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kat1 = kategori_uji(mentor.id, "saring1").await?;
    let kat2 = kategori_uji(mentor.id, "saring2").await?;
    kursus_saring(mentor.id, "gratis", kat1.id, 0, "beginner", "id", false, 5).await?;
    kursus_saring(mentor.id, "murah", kat1.id, 10_000, "intermediate", "id", true, 50).await?;
    kursus_saring(mentor.id, "mahal", kat2.id, 100_000, "advanced", "en", false, 10).await?;

    app.get("/api/courses?free_only=true")
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("data.0.title", "Kursus Saring gratis");
    app.get(format!("/api/courses?category_id={}", kat1.id))
        .await
        .assert_ok()
        .assert_json_path("total", 2);
    app.get(format!("/api/courses?category_id={}", kat2.id))
        .await
        .assert_ok()
        .assert_json_path("total", 1);
    app.get("/api/courses?featured=true")
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("data.0.title", "Kursus Saring murah");
    app.get("/api/courses?difficulty=advanced")
        .await
        .assert_ok()
        .assert_json_path("total", 1);
    app.get("/api/courses?language=en")
        .await
        .assert_ok()
        .assert_json_path("total", 1);
    app.get("/api/courses?sort=popular")
        .await
        .assert_ok()
        .assert_json_path("data.0.title", "Kursus Saring murah")
        .assert_json_path("data.1.title", "Kursus Saring mahal");

    Ok(())
}
