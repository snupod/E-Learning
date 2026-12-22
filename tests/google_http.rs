//! HTTP feature test Google: endpoint tokeninfo Google difake lewat
//! `laravel::http::client` (`client::fake`), jadi suite tidak menyentuh
//! jaringan. Kontrak POST /auth/google tidak berubah: diterima
//! `{credential, mode}` + cookie nonce `lms_google_nonce`.

use app::modules::identitas::models::User;
use laravel::http::client;
use laravel::model::create;
use laravel::testing::prelude::*;
use serde_json::{Value, json};

const CLIENT_ID: &str = "123456789012-uji.apps.googleusercontent.com";
const NONCE: &str = "nonce-uji-google";
const SUBJECT: &str = "subject-google-uji";
const EMAIL: &str = "pengguna.google@uji.test";

/// Aplikasi test dengan client id Google dari `with_envs`: kedua situs Google
/// membaca section config `Identitas`, bukan process env.
fn aplikasi_google() -> Application {
    app::testing::configure()
        .with_env("GOOGLE_CLIENT_ID", CLIENT_ID)
        .create()
}

/// Bentuk respons tokeninfo Google untuk token yang sah: `exp` dan
/// `email_verified` berupa teks (bukan angka/boolean) seperti aslinya.
fn tokeninfo_sah() -> Value {
    let exp = (laravel::now().timestamp().as_second() + 3600).to_string();
    json!({
        "iss": "https://accounts.google.com",
        "azp": CLIENT_ID,
        "aud": CLIENT_ID,
        "sub": SUBJECT,
        "email": EMAIL,
        "email_verified": "true",
        "name": "Pengguna Google Uji",
        "iat": "1000",
        "exp": exp,
        "nonce": NONCE,
    })
}

/// POST credential ke handler Google existing.
async fn kirim_google(app: &Application, mode: &str) -> laravel::testing::TestResponse {
    app.post("/auth/google")
        .cookie("lms_google_nonce", NONCE)
        .json(json!({ "credential": "token-google-uji", "mode": mode }))
        .await
}

#[laravel::test(app = aplikasi_google)]
async fn sukses_google_masuk_pengguna_existing(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() {
        email: EMAIL,
        is_active: true,
        password_set: false,
        google_subject: Some(SUBJECT.to_owned()),
    })
    .await?;
    let http = client::fake().with("oauth2.googleapis.com/tokeninfo*", tokeninfo_sah());

    let respons = kirim_google(&app, "login").await;
    respons
        .assert_ok()
        .assert_json_path("user.email", EMAIL)
        .assert_authenticated_as(&user);
    http.assert_sent(|request| {
        request.method() == laravel::http::Method::GET
            && request.url().contains("oauth2.googleapis.com/tokeninfo")
            && request.url().contains("id_token=token-google-uji")
    });

    Ok(())
}

#[laravel::test(app = aplikasi_google)]
async fn sukses_google_register_user_baru(app: Application) -> laravel::Result<()> {
    let _http = client::fake().with("oauth2.googleapis.com/tokeninfo*", tokeninfo_sah());

    let respons = kirim_google(&app, "register").await;
    respons
        .assert_ok()
        .assert_json_path("user.email", EMAIL)
        .assert_json_path("user.role", "student")
        .assert_json_path("user.hasUserPassword", false);

    let user = User::first_where(User::email.eq(EMAIL))
        .await?
        .expect("akun Google baru harus tersimpan");
    respons.assert_authenticated_as(&user);
    assert_eq!(user.google_subject.as_deref(), Some(SUBJECT));
    assert!(!user.password_set, "akun Google murni: passwordSet=false");
    app.assert_database_has("users", json!({ "id": user.id, "email": EMAIL }))
        .await;

    Ok(())
}

#[laravel::test(app = aplikasi_google)]
async fn gagal_google_mode_masuk_tanpa_akun_tidak_membuat_akun(app: Application) {
    let _http = client::fake().with("oauth2.googleapis.com/tokeninfo*", tokeninfo_sah());

    // Kebijakan lama: mode masuk TIDAK membuat akun (403), database tetap kosong.
    kirim_google(&app, "login").await.assert_status(403).assert_guest();
    app.assert_database_missing("users", json!({ "email": EMAIL })).await;
}

#[laravel::test(app = aplikasi_google)]
async fn gagal_google_aud_salah_ditolak(app: Application) {
    let mut tokeninfo = tokeninfo_sah();
    tokeninfo["aud"] = json!("999-client-lain.apps.googleusercontent.com");
    let _http = client::fake().with("oauth2.googleapis.com/tokeninfo*", tokeninfo);

    kirim_google(&app, "register")
        .await
        .assert_unauthorized()
        .assert_see("Login Google tidak valid")
        .assert_guest();
    app.assert_database_missing("users", json!({ "email": EMAIL })).await;
}

#[laravel::test(app = aplikasi_google)]
async fn gagal_google_nonce_tidak_cocok_ditolak(app: Application) {
    let mut tokeninfo = tokeninfo_sah();
    tokeninfo["nonce"] = json!("nonce-orientasi-lain");
    let _http = client::fake().with("oauth2.googleapis.com/tokeninfo*", tokeninfo);

    kirim_google(&app, "register")
        .await
        .assert_unauthorized()
        .assert_see("Login Google tidak valid")
        .assert_guest();
    app.assert_database_missing("users", json!({ "email": EMAIL })).await;
}

#[laravel::test(app = aplikasi_google)]
async fn gagal_google_tokeninfo_gagal_dihubungi_galat_jujur(app: Application) {
    let http = client::fake().with("oauth2.googleapis.com/tokeninfo*", client::failed_connection());

    // Gangguan upstream dibedakan dari token tidak valid: 502, bukan 401 generik.
    kirim_google(&app, "register")
        .await
        .assert_status(502)
        .assert_see("Verifikasi Google tidak dapat dihubungi")
        .assert_guest();
    http.assert_sent_count(1);
    app.assert_database_missing("users", json!({ "email": EMAIL })).await;
}

#[laravel::test(app = aplikasi_google)]
async fn sukses_konfigurasi_google_mengirim_client_id_dan_nonce(app: Application) {
    app.get("/auth/google")
        .await
        .assert_ok()
        .assert_json_path("clientId", CLIENT_ID)
        .assert_json_path_where("nonce", |nonce: String| !nonce.is_empty())
        .assert_cookie_present("lms_google_nonce");
}

#[laravel::test]
async fn sukses_konfigurasi_google_kosong_menyembunyikan_tombol(app: Application) {
    app.get("/auth/google")
        .await
        .assert_ok()
        .assert_json(json!({ "clientId": null, "nonce": null }))
        .assert_cookie_missing("lms_google_nonce");
}
