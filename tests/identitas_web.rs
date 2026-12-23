//! Feature test halaman web identitas (Inertia): login tamu, login gagal,
//! dan jalur terautentik profil — kontrak shared props gelombang fondasi
//! (`auth.user` DTO aman tanpa `google_subject`).
//!
//! Rute `routes_halaman` identitas/pengaturan didaftarkan integrator ke grup
//! web; test ini menargetkan URL halaman tersebut apa adanya.

use app::modules::identitas::models::{Role, User};
use app::modules::identitas::{actions, domain::totp};
use laravel::model::create;
use laravel::testing::prelude::*;

/// Kode TOTP sekarang dari rahasia base32 tersimpan.
fn kode_totp_sekarang(rahasia: &str) -> String {
    let bita = totp::base32_decode(rahasia).expect("rahasia base32");
    totp::kode_totp(&bita, app::adaptor::waktu::sekarang().as_second())
}

/// Aktifkan 2FA lewat aksi langsung (alur halaman diuji di test lain).
async fn aktifkan_2fa(user: &User) -> laravel::Result<(String, Vec<String>)> {
    let siap = actions::siapkan_dua_faktor(user.id).await?;
    let kode = kode_totp_sekarang(&siap.secret);
    let kode_pemulihan = actions::aktifkan_dua_faktor(user.id, &kode).await?;
    Ok((siap.secret, kode_pemulihan))
}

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
async fn login_web_mengarahkan_panel_per_peran_lama(app: Application) -> laravel::Result<()> {
    for (role, tujuan) in [
        (Role::Student, "/belajar"),
        (Role::Mentor, "/mentor"),
        (Role::Admin, "/admin"),
    ] {
        let user = create!(User::factory() { password: "password", is_active: true, role }).await?;
        app.post("/login")
            .form([("email", user.email.as_str()), ("password", "password")])
            .await
            .assert_redirect_to(tujuan);
    }

    Ok(())
}

#[laravel::test]
async fn login_web_mengarahkan_panel_per_peran_baru(app: Application) -> laravel::Result<()> {
    for (role, tujuan) in [(Role::Writer, "/admin/artikel"), (Role::Creator, "/mentor")] {
        let user = create!(User::factory() { password: "password", is_active: true, role }).await?;
        app.post("/login")
            .form([("email", user.email.as_str()), ("password", "password")])
            .await
            .assert_redirect_to(tujuan);
    }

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

#[laravel::test]
async fn alur_identitas_masuk_dua_faktor_web(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    let (rahasia, _) = aktifkan_2fa(&user).await?;

    let masuk = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    masuk.assert_redirect_to("/login/2fa").assert_guest();

    app.get("/login/2fa")
        .with_cookies_from(&masuk)
        .await
        .assert_inertia()
        .component("Auth/DuaFaktor");

    // Kode salah: kembali ke form dengan galat field.
    app.post("/login/2fa")
        .with_cookies_from(&masuk)
        .from("/login/2fa")
        .form([("code", "abcdef")])
        .await
        .assert_redirect_back_with_errors(&["code"]);

    // Kode TOTP benar: sesi jadi dan diarahkan ke halaman peran.
    app.post("/login/2fa")
        .with_cookies_from(&masuk)
        .form([("code", kode_totp_sekarang(&rahasia).as_str())])
        .await
        .assert_redirect()
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_dua_faktor_web_tanpa_tantangan(app: Application) -> laravel::Result<()> {
    app.get("/login/2fa")
        .await
        .assert_redirect_to("/login")
        .assert_session_present("error");
    app.post("/login/2fa")
        .form([("code", "123456")])
        .await
        .assert_redirect_to("/login")
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_dua_faktor_web_kedaluwarsa(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    let (rahasia, _) = aktifkan_2fa(&user).await?;
    let masuk = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;

    app.travel(6.minutes());
    app.post("/login/2fa")
        .with_cookies_from(&masuk)
        .form([("code", kode_totp_sekarang(&rahasia).as_str())])
        .await
        .assert_redirect_to("/login")
        .assert_guest();

    Ok(())
}
