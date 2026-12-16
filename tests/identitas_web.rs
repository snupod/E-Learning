//! Feature test halaman web identitas (Inertia): login tamu, login gagal,
//! dan jalur terautentik profil — kontrak shared props gelombang fondasi
//! (`auth.user` DTO aman tanpa `google_subject`).
//!
//! Rute `routes_halaman` identitas/pengaturan didaftarkan integrator ke grup
//! web; test ini menargetkan URL halaman tersebut apa adanya.

use app::modules::identitas::models::User;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn tamu_melihat_login_sebagai_inertia_tanpa_user(app: Application) -> laravel::Result<()> {
    app.get("/login")
        .await
        .assert_inertia()
        .component("Auth/Login")
        .has("auth")
        // Shared props fondasi: tamu mendapat `auth.user = null`, bukan kunci hilang.
        .satisfies("auth.user", |user: Option<String>| user.is_none());

    Ok(())
}

#[laravel::test]
async fn login_kredensial_salah_redirect_back_dengan_error_sesi(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    app.post("/login")
        .from("/login")
        .form([("email", user.email.as_str()), ("password", "salah-password")])
        .await
        .assert_redirect_back_with_errors(&["email"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn profil_memuat_auth_user_tanpa_google_subject(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    app.get("/profil")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Profil/ProfilSaya")
        .has("auth.user")
        .equals("auth.user.email", user.email.as_str())
        .missing("auth.user.google_subject")
        .missing("profil.google_subject");

    Ok(())
}
