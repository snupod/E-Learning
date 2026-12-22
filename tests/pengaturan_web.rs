//! Feature test halaman admin pengaturan (Halaman situs): daftar via Inertia,
//! simpan via PATCH, dan guard peran. Memakai registrasi aplikasi nyata
//! (`src/routes/web.rs`) serta pola login cookie sesi `tests/smoke_grup.rs`.

use app::modules::identitas::models::{Role, User};
use laravel::model::create;
use laravel::testing::{TestResponse, prelude::*};

async fn pengguna(role: Role) -> laravel::Result<User> {
    create!(User::factory() { password: "password", is_active: true, role }).await
}

async fn masuk_cookie(app: &Application, user: &User) -> TestResponse {
    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(user);
    login
}

#[laravel::test]
async fn admin_halaman_web_daftar_dan_simpan(app: Application) -> laravel::Result<()> {
    let admin = pengguna(Role::Admin).await?;
    let login = masuk_cookie(&app, &admin).await;

    app.get("/admin/halaman")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Halaman")
        .has("halaman");

    app.patch("/admin/halaman/privasi")
        .with_cookies_from(&login)
        .json(json!({
            "title": "Kebijakan Privasi Uji",
            "content": "Isi uji kebijakan privasi.",
        }))
        .await
        .assert_redirect();

    app.assert_database_has(
        "pages",
        json!({ "slug": "privasi", "title": "Kebijakan Privasi Uji", "content": "Isi uji kebijakan privasi." }),
    )
    .await;

    // Halaman publik ikut menyajikan isi tersimpan.
    app.get("/privasi")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/SitePage")
        .equals("halaman.title", "Kebijakan Privasi Uji");

    // Halaman tentang-kami kini punya rute web (sebelumnya hanya slug domain).
    app.get("/tentang-kami")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/SitePage")
        .equals("halaman.slug", "tentang-kami");

    Ok(())
}

#[laravel::test]
async fn siswa_ditolak_di_halaman_admin_pengaturan(app: Application) -> laravel::Result<()> {
    let siswa = pengguna(Role::Student).await?;
    let login = masuk_cookie(&app, &siswa).await;

    app.get("/admin/halaman")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.patch("/admin/halaman/privasi")
        .with_cookies_from(&login)
        .json(json!({ "title": "X", "content": "Y" }))
        .await
        .assert_forbidden();

    // Tamu dialihkan ke halaman masuk.
    app.get("/admin/halaman").await.assert_redirect();

    Ok(())
}
