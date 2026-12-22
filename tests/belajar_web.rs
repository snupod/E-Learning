//! Feature test halaman web belajar (pola `tests/smoke_grup.rs`): tanpa
//! login dialihkan ke halaman masuk; login identitas membuka halaman
//! Inertia `Belajar/BelajarSaya` pada GET /belajar.

use app::modules::belajar::models::Certificate;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::Course;
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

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
