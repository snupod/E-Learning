//! Feature test HTTP JSON API modul sosial: diskusi peserta, ulasan
//! upsert + agregat, pengumuman mentor, notifikasi unread/read-all.
//! Status peserta dibuktikan lewat enroll HTTP modul belajar sungguhan.

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::Course;
use app::modules::sosial::models::{Discussion, DiscussionReply, Notification, Review};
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
async fn alur_sosial_diskusi_ulasan_pengumuman_notifikasi(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let luar = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_mentor = masuk(&app, &mentor).await;
    let login_siswa = masuk(&app, &siswa).await;
    let login_luar = masuk(&app, &luar).await;

    let course = create!(Course {
        title: "Kursus HTTP Sosial",
        slug: format!("http-sosial-{}", mentor.id),
        summary: "Ringkasan uji HTTP",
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

    // Peserta sungguhan lewat enroll HTTP belajar; orang luar tidak enroll.
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok();

    // Non-peserta membuat thread -> 403.
    app.post(format!("/api/discussions/course/{}", course.id))
        .with_cookies_from(&login_luar)
        .json(json!({ "body": "Pertanyaan dari orang luar kursus" }))
        .await
        .assert_forbidden();

    // Non-peserta membuat ulasan -> 403.
    app.post("/api/reviews")
        .with_cookies_from(&login_luar)
        .json(json!({ "course_id": course.id, "rating": 5, "review": "Ulasan luar" }))
        .await
        .assert_forbidden();

    // Peserta membuka thread diskusi.
    let thread = app
        .post(format!("/api/discussions/course/{}", course.id))
        .with_cookies_from(&login_siswa)
        .json(json!({ "body": "Bagaimana cara menyelesaikan tugas pertama?" }))
        .await;
    thread
        .assert_ok()
        .assert_json_path("item.body", "Bagaimana cara menyelesaikan tugas pertama?");
    let body_thread: serde_json::Value = thread.json();
    let thread_id = body_thread["item"]["id"].as_u64().expect("thread wajib membawa id");

    // Antrian mentor: satu pertanyaan belum dijawab.
    app.get("/api/discussions/mentor/unanswered-count")
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_json_path("count", 1);

    // Mentor membalas -> antrean kosong; peserta membalas lagi -> tetap tampil.
    app.post(format!("/api/discussions/thread/{thread_id}/replies"))
        .with_cookies_from(&login_mentor)
        .json(json!({ "body": "Jawaban mentor untuk pertanyaan tersebut" }))
        .await
        .assert_ok();
    app.get("/api/discussions/mentor/unanswered-count")
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_json_path("count", 0);

    app.post(format!("/api/discussions/thread/{thread_id}/replies"))
        .with_cookies_from(&login_siswa)
        .json(json!({ "body": "Terima kasih, sudah jelas sekarang" }))
        .await
        .assert_ok();

    let daftar = app
        .get(format!("/api/discussions/course/{}", course.id))
        .with_cookies_from(&login_siswa)
        .await;
    daftar.assert_ok();
    let body_daftar: serde_json::Value = daftar.json();
    let replies = body_daftar["items"][0]["replies"]
        .as_array()
        .expect("thread wajib membawa replies");
    assert_eq!(replies.len(), 2, "dua balasan harus tersimpan: {body_daftar}");

    // Ulasan upsert: rating 5 lalu diubah 4 oleh peserta yang sama.
    let ulasan1 = app
        .post("/api/reviews")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id, "rating": 5, "review": "Materi sangat bagus" }))
        .await;
    ulasan1.assert_ok().assert_json_path("rating", 5);
    let id_ulasan1 = ulasan1.json()["id"].as_u64().expect("ulasan membawa id");

    let course_terbaca = Course::find(course.id).await?.expect("course harus ada");
    assert_eq!(course_terbaca.rating_count, 1);
    assert_eq!(course_terbaca.rating_avg, 5.0);

    let ulasan2 = app
        .post("/api/reviews")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id, "rating": 4, "review": "Diperbarui: cukup bagus" }))
        .await;
    ulasan2.assert_ok().assert_json_path("rating", 4);
    assert_eq!(
        ulasan2.json()["id"].as_u64(),
        Some(id_ulasan1),
        "upsert harus memakai baris ulasan yang sama"
    );

    let course_terbaca = Course::find(course.id).await?.expect("course harus ada");
    assert_eq!(course_terbaca.rating_count, 1, "upsert tidak menambah jumlah ulasan");
    assert_eq!(course_terbaca.rating_avg, 4.0, "agregat mengikuti rating terbaru");

    // Rating di luar 1..5 -> 422.
    app.post("/api/reviews")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id, "rating": 9, "review": "kepanjangan" }))
        .await
        .assert_status(422);

    // Siswa biasa tidak boleh membuat pengumuman mentor.
    app.post(format!("/api/mentor/courses/{}/announcements", course.id))
        .with_cookies_from(&login_siswa)
        .json(json!({ "title": "Pengumuman palsu", "body": "Isi pengumuman palsu dari siswa" }))
        .await
        .assert_forbidden();

    // Mentor membuat pengumuman -> notifikasi peserta muncul.
    app.post(format!("/api/mentor/courses/{}/announcements", course.id))
        .with_cookies_from(&login_mentor)
        .json(json!({ "title": "Jadwal kelas tambahan", "body": "Ada kelas tambahan pekan ini" }))
        .await
        .assert_ok()
        .assert_json_path("title", "Jadwal kelas tambahan");

    // Notifikasi peserta: balasan mentor (1) + pengumuman (1) = 2 belum dibaca.
    app.get("/api/notifications/unread-count")
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_path("count", 2);

    let notifs = app.get("/api/notifications").with_cookies_from(&login_siswa).await;
    notifs.assert_ok().assert_see("Jadwal kelas tambahan");
    let body_notif: serde_json::Value = notifs.json();
    let items = body_notif["items"].as_array().expect("notifikasi membawa items");
    let pengumuman = items
        .iter()
        .find(|i| i["type"] == "announcement")
        .expect("notifikasi pengumuman harus ada");
    let id_pengumuman = pengumuman["id"].as_u64().expect("notifikasi membawa id");

    // Tandai satu dibaca -> unread 1; tandai ulang -> 404 (paritas lama).
    app.patch(format!("/api/notifications/{id_pengumuman}/read"))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok();
    app.get("/api/notifications/unread-count")
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_path("count", 1);
    app.patch(format!("/api/notifications/{id_pengumuman}/read"))
        .with_cookies_from(&login_siswa)
        .await
        .assert_not_found();

    // Baca semua -> unread 0; DB terkonfirmasi langsung.
    app.post("/api/notifications/read-all")
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok();
    app.get("/api/notifications/unread-count")
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_path("count", 0);

    let sisa = Notification::query()
        .filter(Notification::user_id.eq(siswa.id) & Notification::notifikasi_type.eq("announcement"))
        .first()
        .await?;
    assert!(sisa.expect("notifikasi pengumuman ada").read_at.is_some());

    Ok(())
}

#[laravel::test]
async fn gagal_sosial_http_tanpa_login_dan_siswa_di_antrian_mentor(app: Application) -> laravel::Result<()> {
    // Tanpa sesi: endpoint sosial terautentikasi menolak.
    app.get("/api/notifications").await.assert_unauthorized();

    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_siswa = masuk(&app, &siswa).await;

    // Siswa biasa bukan mentor/admin: antrean belum dijawab mentor -> 403.
    app.get("/api/discussions/mentor/unanswered-count")
        .with_cookies_from(&login_siswa)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn sukses_sosial_hapus_diskusi_balasan_ulasan_dan_notifikasi(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let siswa_lain = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_siswa = masuk(&app, &siswa).await;
    let login_lain = masuk(&app, &siswa_lain).await;
    let login_mentor = masuk(&app, &mentor).await;
    let login_admin = masuk(&app, &admin).await;

    let course = create!(Course {
        title: "Kursus Hapus Sosial",
        slug: format!("http-hapus-sosial-{}", mentor.id),
        summary: "Ringkasan uji hapus sosial",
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
    app.post("/api/enrollments")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok();

    // Diskusi + balasan oleh peserta.
    let thread = app
        .post(format!("/api/discussions/course/{}", course.id))
        .with_cookies_from(&login_siswa)
        .json(json!({ "body": "Thread yang akan dihapus" }))
        .await;
    thread.assert_ok();
    let thread_id = thread.json()["item"]["id"].as_u64().expect("thread.id wajib ada");
    let balasan = app
        .post(format!("/api/discussions/thread/{thread_id}/replies"))
        .with_cookies_from(&login_siswa)
        .json(json!({ "body": "Balasan yang akan dihapus" }))
        .await;
    balasan.assert_ok();
    let reply_id = balasan.json()["item"]["replies"][0]["id"]
        .as_u64()
        .expect("reply.id wajib ada");

    // Orang luar (bukan peserta) tidak boleh menghapus balasan.
    app.delete(format!("/api/discussions/thread/{thread_id}/replies/{reply_id}"))
        .with_cookies_from(&login_lain)
        .await
        .assert_forbidden();

    // Penulis menghapus balasannya sendiri.
    app.delete(format!("/api/discussions/thread/{thread_id}/replies/{reply_id}"))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_count_at("item.replies", 0);
    app.assert_database_missing("discussion_replies", json!({ "id": reply_id }))
        .await;

    // Mentor (bukan penulis, bukan admin) tidak boleh menghapus thread siswa.
    app.delete(format!("/api/discussions/thread/{thread_id}"))
        .with_cookies_from(&login_mentor)
        .await
        .assert_forbidden();

    // Admin boleh menghapus thread mana pun.
    app.delete(format!("/api/discussions/thread/{thread_id}"))
        .with_cookies_from(&login_admin)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_missing("discussions", json!({ "id": thread_id }))
        .await;

    // Ulasan: hanya penulis (admin pun tidak dikecualikan) yang boleh hapus.
    let ulasan = app
        .post("/api/reviews")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id, "rating": 5, "review": "Ulasan akan dihapus" }))
        .await;
    ulasan.assert_ok();
    let review_id = ulasan.json()["id"].as_u64().expect("review.id wajib ada");
    app.delete(format!("/api/reviews/{review_id}"))
        .with_cookies_from(&login_lain)
        .await
        .assert_forbidden();
    app.delete(format!("/api/reviews/{review_id}"))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_missing("reviews", json!({ "id": review_id })).await;
    let course_terbaca = Course::find(course.id).await?.expect("course harus ada");
    assert_eq!(course_terbaca.rating_count, 0, "agregat rating ikut ditulis ulang");
    assert_eq!(course_terbaca.rating_avg, 0.0);

    // Notifikasi: hanya milik sendiri yang benar-benar terhapus.
    let notif = create!(Notification {
        title: "Notifikasi akan dihapus",
        user_id: siswa.id,
        ..
    })
    .await?;
    app.delete(format!("/api/notifications/{}", notif.id))
        .with_cookies_from(&login_lain)
        .await
        .assert_ok();
    app.assert_database_has("notifications", json!({ "id": notif.id }))
        .await;

    app.delete(format!("/api/notifications/{}", notif.id))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_json_path("success", true);
    app.assert_database_missing("notifications", json!({ "id": notif.id }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_sosial_http_halaman_mentor_tanya_jawab_dan_ulasan(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let penilai = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_mentor = masuk(&app, &mentor).await;

    let course = create!(Course {
        title: "Kursus Halaman Mentor Sosial",
        slug: format!("halaman-mentor-sosial-{}", mentor.id),
        summary: "Ringkasan uji halaman mentor",
        description: "Deskripsi uji HTTP halaman mentor sosial.",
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

    // Dua thread: satu sudah dijawab mentor, satu belum.
    let thread_dijawab = create!(Discussion {
        body: "Pertanyaan yang sudah dijawab",
        course_id: course.id,
        user_id: siswa.id,
        ..
    })
    .await?;
    create!(DiscussionReply {
        body: "Jawaban mentor",
        thread_id: thread_dijawab.id,
        user_id: mentor.id,
        ..
    })
    .await?;
    create!(Discussion {
        body: "Pertanyaan yang belum dijawab",
        course_id: course.id,
        user_id: siswa.id,
        ..
    })
    .await?;

    // Dua ulasan: 5 dan 4 -> rata-rata 4.5.
    create!(Review {
        rating: 5,
        review: "Materi sangat bagus",
        course_id: course.id,
        user_id: siswa.id,
        ..
    })
    .await?;
    create!(Review {
        rating: 4,
        review: "Materi cukup bagus",
        course_id: course.id,
        user_id: penilai.id,
        ..
    })
    .await?;

    app.get("/mentor/tanya-jawab")
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Mentor/TanyaJawab")
        .has("kursus")
        .has("threads")
        .first("kursus", |k| {
            k.equals("id", course.id)
                .equals("title", "Kursus Halaman Mentor Sosial")
                .equals("belum_dijawab", 1)
                .equals("jumlah_thread", 2)
                .etc()
        })
        .etc();

    app.get(format!("/mentor/tanya-jawab?course={}", course.id))
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Mentor/TanyaJawab")
        .equals("course_id", course.id)
        .equals("course_title", "Kursus Halaman Mentor Sosial")
        .has_count("threads", 2)
        .etc();

    app.get("/mentor/ulasan")
        .with_cookies_from(&login_mentor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Mentor/Ulasan")
        .has("ulasan")
        .equals("total", 2)
        .first("kursus", |k| {
            k.equals("id", course.id)
                .equals("title", "Kursus Halaman Mentor Sosial")
                .equals("jumlah_ulasan", 2)
                .equals("rata_rating", 4.5)
                .etc()
        })
        .etc();

    Ok(())
}

#[laravel::test]
async fn gagal_sosial_http_halaman_mentor_tanpa_login_dan_siswa(app: Application) -> laravel::Result<()> {
    // Tanpa sesi: halaman panel mentor dialihkan ke halaman masuk.
    app.get("/mentor/tanya-jawab").await.assert_redirect();
    app.get("/mentor/ulasan").await.assert_redirect();

    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_siswa = masuk(&app, &siswa).await;

    // Siswa biasa bukan mentor/admin: gerbang peran menolak 403.
    app.get("/mentor/tanya-jawab")
        .with_cookies_from(&login_siswa)
        .await
        .assert_forbidden();
    app.get("/mentor/ulasan")
        .with_cookies_from(&login_siswa)
        .await
        .assert_forbidden();

    Ok(())
}
