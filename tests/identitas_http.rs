//! HTTP feature test (JSON) modul identitas: pendaftaran OTP/challenge,
//! masuk sesi nyata, profil, dan pengelolaan pengguna oleh admin.
//! Email difake (`mail::fake`); kode OTP diambil dari badan email palsu itu,
//! bukan dari DB — alur persis yang dialami klien nyata.

use app::modules::identitas::models::{Role, TwoFactorAuthentication, User};
use app::modules::identitas::{actions, domain::totp};
use laravel::db;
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
async fn sukses_identitas_admin_buat_user_peran_penulis_dan_pembuat(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;

    for (role, email) in [
        ("writer", "penulis.batch@uji.test"),
        ("creator", "pembuat.batch@uji.test"),
    ] {
        let buat = app
            .post("/users")
            .acting_as(&admin)
            .json(json!({
                "name": format!("Akun {role}"),
                "email": email,
                "password": "rahasia123",
                "role": role,
            }))
            .await;
        buat.assert_ok().assert_json_path("role", role);
        let target_id = buat.json()["id"].as_u64().expect("respons wajib membawa id pengguna");
        app.assert_database_has("users", json!({ "id": target_id, "role": role }))
            .await;
    }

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

#[laravel::test]
async fn sukses_identitas_lupa_sandi_atur_ulang_lalu_masuk_sandi_baru(app: Application) -> laravel::Result<()> {
    let mail = laravel::mail::fake();
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    // Minta kode: jawaban selalu sama, challenge id dipakai langkah berikutnya.
    let minta = app
        .post("/auth/password/forgot")
        .json(json!({ "email": user.email }))
        .await;
    minta
        .assert_ok()
        .assert_json_path("message", minta.json()["message"].clone());
    let challenge_id = minta.json()["challengeId"]
        .as_str()
        .expect("respons pemulihan wajib membawa challengeId")
        .to_owned();
    let kode = kode_dari_email(&mail);

    // Kode salah ditolak tanpa menghanguskan kode yang benar.
    app.post("/auth/password/reset/verify")
        .json(json!({ "email": user.email, "challenge_id": challenge_id, "code": kode_salah(&kode) }))
        .await
        .assert_unprocessable();
    app.post("/auth/password/reset/verify")
        .json(json!({ "email": user.email, "challenge_id": challenge_id, "code": kode }))
        .await
        .assert_ok()
        .assert_json_path("valid", true);

    // Konfirmasi sandi wajib cocok.
    app.post("/auth/password/reset")
        .json(json!({
            "email": user.email,
            "challenge_id": challenge_id,
            "code": kode,
            "new_password": "sandi-baru-123",
            "new_password_confirmation": "beda-sendiri",
        }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["new_password"]);

    app.post("/auth/password/reset")
        .json(json!({
            "email": user.email,
            "challenge_id": challenge_id,
            "code": kode,
            "new_password": "sandi-baru-123",
            "new_password_confirmation": "sandi-baru-123",
        }))
        .await
        .assert_ok()
        .assert_json_path("success", true);

    // Kode sekali pakai: pemakaian ulang ditolak.
    app.post("/auth/password/reset")
        .json(json!({
            "email": user.email,
            "challenge_id": challenge_id,
            "code": kode,
            "new_password": "sandi-lain-123",
            "new_password_confirmation": "sandi-lain-123",
        }))
        .await
        .assert_unprocessable();

    // Sandi lama tidak berlaku lagi; sandi baru bisa dipakai masuk.
    masuk_sebagai(&app, &user.email, "password").await.assert_unauthorized();
    masuk_sebagai(&app, &user.email, "sandi-baru-123")
        .await
        .assert_ok()
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_kirim_ulang_kode_challenge_setelah_jeda(app: Application) -> laravel::Result<()> {
    let mail = laravel::mail::fake();
    let _queue = queue::fake();

    let daftar = app
        .post("/auth/register")
        .json(json!({
            "name": "Kirim Ulang",
            "email": "kirim.ulang@uji.test",
            "password": "rahasia123",
        }))
        .await;
    daftar.assert_ok().assert_json_path("requiresEmailVerification", true);
    let challenge_id = daftar.json()["challengeId"]
        .as_str()
        .expect("respons challenge wajib membawa challengeId")
        .to_owned();

    // Jeda 60 detik belum lewat: ditolak 429.
    app.post("/auth/email/resend")
        .json(json!({ "challenge_id": challenge_id }))
        .await
        .assert_too_many_requests();

    // Lewat jeda: kode baru terkirim dan bisa dipakai.
    app.travel(61.seconds());
    app.post("/auth/email/resend")
        .json(json!({ "challenge_id": challenge_id }))
        .await
        .assert_ok()
        .assert_json_path("requiresEmailVerification", true);
    let kode_baru = kode_dari_email(&mail);

    app.post("/auth/email/verify")
        .json(json!({ "challenge_id": challenge_id, "code": kode_baru }))
        .await
        .assert_ok()
        .assert_json_path("user.email", "kirim.ulang@uji.test");
    app.assert_database_has("users", json!({ "email": "kirim.ulang@uji.test" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_ganti_sandi_sesi(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true, password_set: true }).await?;
    let login = masuk_sebagai(&app, &user.email, "password").await;
    login.assert_ok();

    // Sandi lama salah -> 401; konfirmasi tidak cocok -> 422.
    app.patch("/auth/password")
        .with_cookies_from(&login)
        .json(json!({
            "current_password": "salah-sekali",
            "new_password": "sandi-baru-123",
            "new_password_confirmation": "sandi-baru-123",
        }))
        .await
        .assert_unauthorized();
    app.patch("/auth/password")
        .with_cookies_from(&login)
        .json(json!({
            "current_password": "password",
            "new_password": "sandi-baru-123",
            "new_password_confirmation": "beda-sendiri",
        }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["new_password"]);

    let ganti = app
        .patch("/auth/password")
        .with_cookies_from(&login)
        .json(json!({
            "current_password": "password",
            "new_password": "sandi-baru-123",
            "new_password_confirmation": "sandi-baru-123",
        }))
        .await;
    ganti.assert_ok().assert_json_path("success", true);

    // Sesi saat ini tetap sah (cookie sesi terbaru dari respons ganti sandi);
    // kredensial lama tidak berlaku, kredensial baru bisa.
    app.get("/auth/me").with_cookies_from(&ganti).await.assert_ok();
    masuk_sebagai(&app, &user.email, "password").await.assert_unauthorized();
    masuk_sebagai(&app, &user.email, "sandi-baru-123").await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_sso_terbit_dan_tukar_sekali_pakai(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    let login = masuk_sebagai(&app, &user.email, "password").await;

    let terbit = app.post("/auth/sso/token").with_cookies_from(&login).await;
    terbit
        .assert_ok()
        .assert_json_path("appId", "ai-tools")
        .assert_json_path("redirectUrl", terbit.json()["redirectUrl"].clone());
    let token = terbit.json()["token"]
        .as_str()
        .expect("respons SSO wajib membawa token")
        .to_owned();

    // Tukar sebagai tamu: sesi pengguna terbentuk.
    let tukar = app.post("/auth/sso/exchange").json(json!({ "token": token })).await;
    tukar
        .assert_ok()
        .assert_json_path("user.email", user.email.as_str())
        .assert_json_path("appId", "ai-tools");
    app.get("/auth/me")
        .with_cookies_from(&tukar)
        .await
        .assert_ok()
        .assert_json_path("email", user.email.as_str());

    // Token sekali pakai: tukar ulang ditolak.
    app.post("/auth/sso/exchange")
        .json(json!({ "token": token }))
        .await
        .assert_unauthorized();

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_admin_daftar_dan_ekspor_pengguna(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;

    // Daftar admin: filter peran + pencarian.
    app.get("/users?role=mentor")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("items.0.email", mentor.email.as_str());
    app.get(format!("/users?q={}", siswa.email))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("items.0.id", siswa.id);

    // Ekspor CSV: hanya baris yang cocok filter, dengan tajuk kolom.
    let ekspor = app.get("/users/export?role=mentor").acting_as(&admin).await;
    ekspor
        .assert_ok()
        .assert_header_contains("content-type", "text/csv")
        .assert_header_contains("content-disposition", "users.csv");
    let csv = ekspor.text();
    assert!(csv.contains(mentor.email.as_str()), "CSV harus memuat mentor: {csv}");
    assert!(
        !csv.contains(siswa.email.as_str()),
        "CSV tidak boleh memuat siswa: {csv}"
    );

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_akun_nonaktif_403(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: false }).await?;

    app.post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await
        .assert_forbidden()
        .assert_see("Akun dinonaktifkan")
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_email_terdaftar_409(app: Application) -> laravel::Result<()> {
    let _mail = laravel::mail::fake();
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    app.post("/auth/register/send-otp")
        .json(json!({ "email": user.email, "name": "Duplikat" }))
        .await
        .assert_status(409);
    app.post("/auth/register")
        .json(json!({
            "name": "Duplikat",
            "email": user.email,
            "password": "rahasia123",
        }))
        .await
        .assert_status(409);

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_dibatasi_throttle(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    // Batas 5 percobaan per menit per bucket: lima 401, percobaan keenam 429.
    for _ in 0..5 {
        app.post("/auth/login")
            .json(json!({ "email": user.email, "password": "salah-sandi" }))
            .await
            .assert_unauthorized();
    }
    app.post("/auth/login")
        .json(json!({ "email": user.email, "password": "salah-sandi" }))
        .await
        .assert_too_many_requests();

    Ok(())
}

// ---------------------------------------------------------------------------
// Dua faktor (TOTP + kode pemulihan)
// ---------------------------------------------------------------------------

/// Kode TOTP sekarang dari rahasia base32 tersimpan.
fn kode_totp_sekarang(rahasia: &str) -> String {
    let bita = totp::base32_decode(rahasia).expect("rahasia base32");
    totp::kode_totp(&bita, app::adaptor::waktu::sekarang().as_second())
}

/// Aktifkan 2FA lewat aksi langsung (alur halaman diuji terpisah); kembalikan
/// rahasia base32 dan kode pemulihan asli sekali tampil.
async fn aktifkan_2fa(user: &User) -> laravel::Result<(String, Vec<String>)> {
    let siap = actions::siapkan_dua_faktor(user.id).await?;
    let kode = kode_totp_sekarang(&siap.secret);
    let kode_pemulihan = actions::aktifkan_dua_faktor(user.id, &kode).await?;
    Ok((siap.secret, kode_pemulihan))
}

#[laravel::test]
async fn alur_identitas_profil_dua_faktor_aktivasi_dan_login_totp(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    // Pengaturan tertunda: secret disimpan terenkripsi, bukan plaintext.
    app.post("/profil/2fa/siapkan").acting_as(&user).await.assert_redirect();
    let baris = TwoFactorAuthentication::first_where(TwoFactorAuthentication::user_id.eq(user.id))
        .await?
        .expect("baris 2FA tertunda");
    assert!(baris.confirmed_at.is_none());
    let rahasia = baris.secret.to_string();
    let mentah: Option<String> = db::query!("SELECT secret FROM two_factor_authentications WHERE user_id = {user.id}")
        .scalar::<String>()
        .await?;
    assert_ne!(mentah.as_deref(), Some(rahasia.as_str()));

    app.get("/profil")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Profil/ProfilSaya")
        .satisfies("dua_faktor.menunggu.secret", |secret: String| secret == rahasia)
        .equals("dua_faktor.aktif", false);

    // Kode salah tidak mengaktifkan.
    let kode = kode_totp_sekarang(&rahasia);
    let salah = if kode == "000000" { "111111" } else { "000000" };
    app.post("/profil/2fa/aktifkan")
        .acting_as(&user)
        .from("/profil")
        .form([("code", salah)])
        .await
        .assert_redirect_back_with_errors(&["code"]);
    let baris = TwoFactorAuthentication::first_where(TwoFactorAuthentication::user_id.eq(user.id))
        .await?
        .expect("baris tetap ada");
    assert!(baris.confirmed_at.is_none());

    // Kode benar: aktif dan kode pemulihan ditampilkan sekali lewat sesi.
    app.post("/profil/2fa/aktifkan")
        .acting_as(&user)
        .from("/profil")
        .form([("code", kode_totp_sekarang(&rahasia).as_str())])
        .await
        .assert_redirect()
        .assert_session_where("kode_pemulihan", |kode: Vec<String>| kode.len() == 8);
    let baris = TwoFactorAuthentication::first_where(TwoFactorAuthentication::user_id.eq(user.id))
        .await?
        .expect("baris 2FA aktif");
    assert!(baris.confirmed_at.is_some());

    // Login JSON: kredensial sah belum membuat sesi; kode TOTP menyelesaikannya.
    let masuk = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;
    masuk.assert_ok().assert_json_path("two_factor", true).assert_guest();
    app.post("/auth/2fa")
        .with_cookies_from(&masuk)
        .json(json!({ "code": kode_totp_sekarang(&rahasia) }))
        .await
        .assert_ok()
        .assert_json_path("user.email", user.email.as_str())
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_dua_faktor_batas_percobaan(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    aktifkan_2fa(&user).await?;
    let masuk = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;
    masuk.assert_json_path("two_factor", true);

    let mut respons = masuk;
    for _ in 0..5 {
        respons = app
            .post("/auth/2fa")
            .with_cookies_from(&respons)
            .json(json!({ "code": "abcdef" }))
            .await;
        respons.assert_status(422);
    }
    // Percobaan kelima menutup sesi pending.
    respons.assert_session_missing("dua_faktor.id");

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_masuk_dua_faktor_kode_pemulihan_sekali_pakai(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    let (_rahasia, kode_pemulihan) = aktifkan_2fa(&user).await?;

    let masuk = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;
    app.post("/auth/2fa")
        .with_cookies_from(&masuk)
        .json(json!({ "code": kode_pemulihan[0] }))
        .await
        .assert_ok()
        .assert_authenticated_as(&user);

    // Kode yang sudah dipakai ditolak; kode lain masih berlaku.
    let masuk = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;
    app.post("/auth/2fa")
        .with_cookies_from(&masuk)
        .json(json!({ "code": kode_pemulihan[0] }))
        .await
        .assert_status(422);
    app.post("/auth/2fa")
        .with_cookies_from(&masuk)
        .json(json!({ "code": kode_pemulihan[1] }))
        .await
        .assert_ok()
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_dua_faktor_kedaluwarsa(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    let (rahasia, _) = aktifkan_2fa(&user).await?;
    let masuk = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;

    app.travel(6.minutes());
    app.post("/auth/2fa")
        .with_cookies_from(&masuk)
        .json(json!({ "code": kode_totp_sekarang(&rahasia) }))
        .await
        .assert_unauthorized()
        .assert_see("kedaluwarsa");

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_dua_faktor_tanpa_tantangan(app: Application) -> laravel::Result<()> {
    app.post("/auth/2fa")
        .json(json!({ "code": "123456" }))
        .await
        .assert_unauthorized()
        .assert_see("kedaluwarsa");

    Ok(())
}

#[laravel::test]
async fn gagal_identitas_masuk_dua_faktor_dibatasi_throttle(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    aktifkan_2fa(&user).await?;
    let masuk = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;

    let mut respons = masuk;
    for _ in 0..5 {
        respons = app
            .post("/auth/2fa")
            .with_cookies_from(&respons)
            .json(json!({ "code": "abcdef" }))
            .await;
        respons.assert_status(422);
    }
    app.post("/auth/2fa")
        .with_cookies_from(&respons)
        .json(json!({ "code": "abcdef" }))
        .await
        .assert_too_many_requests();

    Ok(())
}

#[laravel::test]
async fn alur_identitas_profil_dua_faktor_nonaktifkan(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", password_set: true, is_active: true }).await?;
    let (rahasia, _) = aktifkan_2fa(&user).await?;

    // Sandi salah ditolak; 2FA tetap aktif.
    app.post("/profil/2fa/nonaktifkan")
        .acting_as(&user)
        .from("/profil")
        .form([("password", "salah"), ("code", kode_totp_sekarang(&rahasia).as_str())])
        .await
        .assert_redirect()
        .assert_session_has("error", "Password saat ini salah");
    let baris = TwoFactorAuthentication::first_where(TwoFactorAuthentication::user_id.eq(user.id))
        .await?
        .expect("2FA masih aktif");
    assert!(baris.confirmed_at.is_some());

    app.post("/profil/2fa/nonaktifkan")
        .acting_as(&user)
        .from("/profil")
        .form([
            ("password", "password"),
            ("code", kode_totp_sekarang(&rahasia).as_str()),
        ])
        .await
        .assert_redirect();
    assert!(
        TwoFactorAuthentication::first_where(TwoFactorAuthentication::user_id.eq(user.id))
            .await?
            .is_none(),
        "baris 2FA harus terhapus"
    );

    // Tanpa 2FA, login kembali langsung membuat sesi.
    app.post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await
        .assert_ok()
        .assert_json_path("user.email", user.email.as_str())
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn sukses_identitas_profil_dua_faktor_regenerasi_kode_pemulihan(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    let (rahasia, kode_lama) = aktifkan_2fa(&user).await?;

    app.post("/profil/2fa/kode-pemulihan")
        .acting_as(&user)
        .from("/profil")
        .form([("code", kode_totp_sekarang(&rahasia).as_str())])
        .await
        .assert_redirect()
        .assert_session_where("kode_pemulihan", |kode: Vec<String>| kode.len() == 8);

    // Kode pemulihan lama tidak berlaku lagi; TOTP tetap bisa dipakai.
    let masuk = app
        .post("/auth/login")
        .json(json!({ "email": user.email, "password": "password" }))
        .await;
    app.post("/auth/2fa")
        .with_cookies_from(&masuk)
        .json(json!({ "code": kode_lama[0] }))
        .await
        .assert_status(422);
    app.post("/auth/2fa")
        .with_cookies_from(&masuk)
        .json(json!({ "code": kode_totp_sekarang(&rahasia) }))
        .await
        .assert_ok()
        .assert_authenticated_as(&user);

    Ok(())
}
