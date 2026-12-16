//! Feature test halaman web belajar (pola `tests/smoke_grup.rs`): tanpa
//! login dialihkan ke halaman masuk; login identitas membuka halaman
//! Inertia `Belajar/BelajarSaya` pada GET /belajar.

use app::modules::identitas::models::User;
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
