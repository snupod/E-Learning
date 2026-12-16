//! Smoke grup rute: cookie sesi dari login identitas (grup web) harus
//! dikenali endpoint terautentikasi grup api. Bukti empiris keputusan grup
//! rute integrasi batch 2 — grup api stateless tidak memulai sesi, jadi
//! tanpa middleware sesi tambahan cookie ini tak terbaca di sana.

use app::kernel::kontrak::pengirim_notifikasi::{PengirimNotifikasi, RefTujuan};
use app::modules::identitas::models::User;
use app::modules::katalog::models::Course;
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn smoke_cookie_sesi_login_dikenali_di_grup_web_dan_api(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(&user);

    // Grup web: /auth/me wajib sesi identitas.
    app.get("/auth/me").with_cookies_from(&login).await.assert_ok();

    // Grup api: satu endpoint terautentikasi per modul batch 1-2.
    app.get("/api/enrollments/me")
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.get("/api/notifications")
        .with_cookies_from(&login)
        .await
        .assert_ok();
    // Guard peran `require_role` kini menjaga rute mentor: cookie siswa
    // tetap dikenali sesi, tetapi ditolak 403 oleh peran (bukan 401).
    app.get("/api/mentor/courses")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();

    // Titik panggil belajar yang sudah ada: enroll HTTP pada kursus
    // published gratis berm welcome_message harus mengirim notifikasi
    // welcome lewat kontrak (bukan stub no-op).
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let course = create!(Course {
        title: "Kursus Smoke Batch2",
        slug: format!("smoke-batch2-{}", mentor.id),
        summary: "Ringkasan smoke",
        description: "Deskripsi smoke",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        welcome_message: "Halo peserta smoke",
        mentor_id: mentor.id,
        ..
    })
    .await?;
    app.post("/api/enrollments")
        .with_cookies_from(&login)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok();
    app.get("/api/notifications")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_see("Selamat datang di");

    // Kontrak belajar->sosial: singleton `dyn PengirimNotifikasi` terdaftar
    // di app.rs, adaptornya menulis baris notifications lewat sosial.
    let pengirim = app.resolve::<dyn PengirimNotifikasi>().await;
    pengirim
        .kirim_ke_satu(
            user.id,
            "course_welcome",
            "Halo integrasi",
            "isi uji kontrak",
            Some(RefTujuan {
                jenis_ref: Some("course".to_owned()),
                id: Some("1".to_owned()),
                course_id: None,
            }),
        )
        .await
        .expect("pengiriman kontrak notifikasi harus sukses");

    app.get("/api/notifications")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_see("Halo integrasi");

    Ok(())
}
