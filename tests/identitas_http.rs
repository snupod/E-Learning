//! HTTP feature test (JSON) modul identitas: pendaftaran OTP/challenge,
//! masuk sesi nyata, profil, dan pengelolaan pengguna oleh admin.
//! Email difake (`mail::fake`); kode OTP diambil dari badan email palsu itu,
//! bukan dari DB — alur persis yang dialami klien nyata.

use app::modules::identitas::models::{Role, User};
use laravel::mail::{MailFake, Message};
use laravel::model::create;
use laravel::queue;
use laravel::testing::TestResponse;
use laravel::testing::prelude::*;

/// Ambil kode 6 digit dari email OTP terakhir yang difake.
fn kode_dari_email(mail: &MailFake) -> String {
    let terkirim = mail.sent::<Message>();
    assert!(!terkirim.is_empty(), "email OTP harus terkirim (fake)");
    let teks = terkirim
        .last()
        .expect("email terakhir harus ada")
        .text()
        .expect("badan teks email OTP harus ada");
    teks.split_whitespace()
        .find(|kata| kata.len() == 6 && kata.chars().all(|c| c.is_ascii_digit()))
        .expect("kode 6 digit harus ada di badan email")
        .to_owned()
}

/// Kode salah yang pasti berbeda dari kode asli.
fn kode_salah(asli: &str) -> &'static str {
    if asli == "000000" { "111111" } else { "000000" }
}

async fn masuk_sebagai(app: &Application, email: &str, password: &str) -> TestResponse {
    app.post("/auth/login")
        .json(json!({ "email": email, "password": password }))
        .await
}

#[laravel::test]
async fn sukses_identitas_daftar_otp_langsung_lalu_masuk(app: Application) -> laravel::Result<()> {
    let mail = laravel::mail::fake();
    let queue = queue::fake();

    // 1. Minta OTP pendaftaran.
    app.post("/auth/register/send-otp")
        .json(json!({ "email": "Daftar.Otp@Uji.Test", "name": "Daftar Otp" }))
        .await
        .assert_ok()
        .assert_json_path("success", true);
    let kode = kode_dari_email(&mail);
    mail.assert_sent_where::<Message>(|email| email.has_to("daftar.otp@uji.test"));

    // 2. Daftar dengan OTP: akun terverifikasi jadi + sesi masuk.
    let daftar = app
        .post("/auth/register")
        .json(json!({
            "name": "Daftar Otp",
            "email": "daftar.otp@uji.test",
            "password": "rahasia123",
            "otp": kode,
        }))
        .await;
    daftar
        .assert_ok()
        .assert_json_path("user.email", "daftar.otp@uji.test")
        .assert_json_path("user.role", "student")
        .assert_json_missing_path("user.password");

    let user = User::first_where(User::email.eq("daftar.otp@uji.test"))
        .await?
        .expect("pengguna hasil pendaftaran harus tersimpan");
    daftar.assert_authenticated_as(&user);
    app.assert_database_has("users", json!({ "id": user.id, "email": "daftar.otp@uji.test" }))
        .await;

    // 3. Sesi dari respons daftar terbaca di GET /auth/me.
    app.get("/auth/me")
        .with_cookies_from(&daftar)
        .await
        .assert_ok()
        .assert_json_path("email", "daftar.otp@uji.test");

    // 4. Keluar lalu masuk lagi dengan kredensial sungguhan.
    app.post("/auth/logout").with_cookies_from(&daftar).await.assert_ok();

    let login = masuk_sebagai(&app, "daftar.otp@uji.test", "rahasia123").await;
    login
        .assert_ok()
        .assert_json_path("user.email", "daftar.otp@uji.test")
        .assert_authenticated_as(&user);
    queue.assert_nothing_pushed();

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_daftar_tanpa_otp_verifikasi_email_challenge(app: Application) -> laravel::Result<()> {
    let mail = laravel::mail::fake();
    let _queue = queue::fake();

    // Daftar tanpa OTP: data ditunda di challenge, belum ada akun.
    let daftar = app
        .post("/auth/register")
        .json(json!({
            "name": "Tertunda Uji",
            "email": "tertunda@uji.test",
            "password": "rahasia123",
        }))
        .await;
    daftar
        .assert_ok()
        .assert_json_path("requiresEmailVerification", true)
        .assert_json_path("email", "tertunda@uji.test");
    let challenge_id = daftar.json()["challengeId"]
        .as_str()
        .expect("respons challenge wajib membawa challengeId")
        .to_owned();
    app.assert_database_missing("users", json!({ "email": "tertunda@uji.test" }))
        .await;

    let kode = kode_dari_email(&mail);

    // Kode salah ditolak 401 dan challenge tidak hangus.
    app.post("/auth/email/verify")
        .json(json!({ "challenge_id": challenge_id, "code": kode_salah(&kode) }))
        .await
        .assert_unauthorized()
        .assert_see("Kode verifikasi salah");

    // Kode benar: akun jadi dan sesi masuk.
    let verifikasi = app
        .post("/auth/email/verify")
        .json(json!({ "challenge_id": challenge_id, "code": kode }))
        .await;
    verifikasi
        .assert_ok()
        .assert_json_path("user.email", "tertunda@uji.test");

    app.get("/auth/me")
        .with_cookies_from(&verifikasi)
        .await
        .assert_ok()
        .assert_json_path("email", "tertunda@uji.test");
    app.assert_database_has("users", json!({ "email": "tertunda@uji.test" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_daftar_otp_salah_tidak_membuat_akun(app: Application) -> laravel::Result<()> {
    let mail = laravel::mail::fake();
    let _queue = queue::fake();

    app.post("/auth/register/send-otp")
        .json(json!({ "email": "otp-salah@uji.test", "name": "Otp Salah" }))
        .await
        .assert_ok();
    let kode = kode_dari_email(&mail);

    app.post("/auth/register")
        .json(json!({
            "name": "Otp Salah",
            "email": "otp-salah@uji.test",
            "password": "rahasia123",
            "otp": kode_salah(&kode),
        }))
        .await
        .assert_unprocessable()
        .assert_see("Kode OTP");
    app.assert_database_missing("users", json!({ "email": "otp-salah@uji.test" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_sandi_salah_401(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    app.post("/auth/login")
        .json(json!({ "email": user.email, "password": "sandi-salah-123" }))
        .await
        .assert_unauthorized()
        .assert_see("Email atau password salah")
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_me_dan_profil_tanpa_sesi_401(app: Application) {
    // Grup web: tanpa Accept JSON guard me-redirect ke login; sebagai JSON
    // API (Accept: application/json) jawabannya 401 Unauthenticated.
    app.get("/auth/me")
        .header("accept", "application/json")
        .await
        .assert_unauthorized()
        .assert_see("Unauthenticated");

    app.patch("/users/me")
        .header("accept", "application/json")
        .json(json!({ "name": "Tanpa Sesi" }))
        .await
        .assert_unauthorized();
}

#[laravel::test]
async fn gagal_identitas_daftar_validasi_422(app: Application) {
    app.post("/auth/register")
        .json(json!({ "name": "X", "email": "bukan-email", "password": "short" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["email", "password"]);
}

#[laravel::test]
async fn sukses_identitas_ubah_profil_patch_me(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    let login = masuk_sebagai(&app, &user.email, "password").await;
    login.assert_ok().assert_authenticated_as(&user);

    app.patch("/users/me")
        .with_cookies_from(&login)
        .json(json!({ "name": "Nama Profil Baru", "bio": "Bio profil baru untuk uji." }))
        .await
        .assert_ok()
        .assert_json_path("name", "Nama Profil Baru")
        .assert_json_path("bio", "Bio profil baru untuk uji.")
        .assert_json_path("email", user.email.as_str());

    app.assert_database_has("users", json!({ "id": user.id, "name": "Nama Profil Baru" }))
        .await;

    app.get("/auth/me")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("name", "Nama Profil Baru");

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_admin_buat_dan_ubah_user(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;

    // Admin membuat mentor.
    let buat = app
        .post("/users")
        .acting_as(&admin)
        .json(json!({
            "name": "Mentor Buatan Admin",
            "email": "mentor.batch@uji.test",
            "password": "rahasia123",
            "role": "mentor",
        }))
        .await;
    buat.assert_ok()
        .assert_json_path("email", "mentor.batch@uji.test")
        .assert_json_path("role", "mentor");
    let target_id = buat.json()["id"].as_u64().expect("respons wajib membawa id pengguna");
    app.assert_database_has("users", json!({ "id": target_id, "role": "mentor" }))
        .await;
    // Audit pembuatan akun (aktor admin, target pengguna baru).
    app.assert_database_has(
        "audit_logs",
        json!({
            "actor_id": admin.id,
            "actor_role": "admin",
            "action": "user.create",
            "target_type": "user",
            "target_id": target_id.to_string(),
        }),
    )
    .await;

    // Admin mengubah peran + status.
    app.patch(format!("/users/{target_id}"))
        .acting_as(&admin)
        .json(json!({ "role": "student", "is_active": false }))
        .await
        .assert_ok()
        .assert_json_path("role", "student")
        .assert_json_path("isActive", false);

    app.assert_database_has(
        "users",
        json!({ "id": target_id, "role": "student", "is_active": false }),
    )
    .await;
    // Audit perubahan akun (aktor admin, target pengguna yang sama).
    app.assert_database_has(
        "audit_logs",
        json!({
            "actor_id": admin.id,
            "actor_role": "admin",
            "action": "user.update",
            "target_type": "user",
            "target_id": target_id.to_string(),
        }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_admin_oleh_nonadmin_403(app: Application) -> laravel::Result<()> {
    let student = create!(User::factory() { password: "password", is_active: true }).await?;

    app.post("/users")
        .acting_as(&student)
        .json(json!({
            "name": "Coba Buat",
            "email": "coba.buat@uji.test",
            "password": "rahasia123",
            "role": "mentor",
        }))
        .await
        // 403 dari handler/guard peran: badan generik "Forbidden", status yang dikontrak.
        .assert_forbidden();

    app.assert_database_missing("users", json!({ "email": "coba.buat@uji.test" }))
        .await;

    Ok(())
}
