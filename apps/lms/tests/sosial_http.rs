//! Feature test HTTP JSON API modul sosial: diskusi peserta, ulasan
//! upsert + agregat, pengumuman mentor, notifikasi unread/read-all.
//! Status peserta dibuktikan lewat enroll HTTP modul belajar sungguhan.

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::Course;
use app::modules::sosial::models::Notification;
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
