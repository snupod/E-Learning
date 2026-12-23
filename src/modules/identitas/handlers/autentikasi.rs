//! Handler sesi & pemulihan: masuk/keluar, lupa-atur ulang sandi, Google, ganti sandi,
//! token SSO. Semua memakai guard sesi framework (bukan JWT/refresh lama).

use laravel::auth::Auth;
use laravel::cookie::{Cookie, SameSite};
use laravel::hash::Password;
use laravel::prelude::*;
use laravel::validation::ValidRequest;
use serde_json::{Value, json};

use super::super::actions::{self, HasilAkhir};
use super::super::domain;
use super::super::models::User;
use super::dua_faktor;
use crate::config::identitas::Identitas;

const COOKIE_NONCE_GOOGLE: &str = "lms_google_nonce";

#[laravel::input]
#[validate(anyone)]
pub struct Masuk {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: Password,
    #[serde(default)]
    pub remember: bool,
}

/// POST masuk: periksa kredensial lewat guard, tolak akun nonaktif (urutan lama),
/// lalu buat sesi. Akun ber-2FA belum masuk: tantangan disimpan di sesi dan klien
/// harus mengirim kode lewat [`verifikasi_dua_faktor`].
pub async fn masuk(auth: Auth<User>, session: Session, Valid(form): Valid<Masuk>) -> laravel::Result<Json<Value>> {
    let Some(user) = auth.validate(&form.email, &form.password).await? else {
        return Err(laravel::abort_with(401, "Email atau password salah"));
    };
    match domain::akun::keputusan_masuk(true, user.is_active) {
        domain::akun::KeputusanMasuk::Boleh => {}
        domain::akun::KeputusanMasuk::AkunNonaktif => {
            return Err(laravel::abort_with(403, "Akun dinonaktifkan"));
        }
        domain::akun::KeputusanMasuk::KredensialSalah => {
            return Err(laravel::abort_with(401, "Email atau password salah"));
        }
    }
    if actions::dua_faktor_aktif(user.id).await? {
        dua_faktor::mulai(&session, user.id, form.remember);
        return Ok(Json(json!({ "two_factor": true })));
    }
    auth.login(&user).remember(form.remember).await?;
    Ok(Json(json!({ "user": actions::aman(&user) })))
}

/// POST keluar: cabut sesi framework saat ini.
pub async fn keluar(auth: Auth<User>) -> laravel::Result<Json<Value>> {
    auth.logout().await?;
    Ok(Json(json!({ "success": true })))
}

#[laravel::input]
#[validate(anyone)]
pub struct DuaFaktor {
    #[validate(required, max_length(20))]
    pub code: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct KodeDuaFaktor {
    #[validate(required, max_length(20))]
    pub code: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct NonaktifkanDuaFaktor {
    pub password: Option<Password>,
    #[validate(required, max_length(20))]
    pub code: String,
}

/// POST `/auth/2fa`: lanjutkan tantangan yang dimulai [`masuk`] dengan kode TOTP
/// atau kode pemulihan. Sesi pending ditutup setelah batas percobaan.
pub async fn verifikasi_dua_faktor(
    auth: Auth<User>,
    session: Session,
    Valid(form): Valid<DuaFaktor>,
) -> laravel::Result<Json<Value>> {
    let Some(tantangan) = dua_faktor::ambil(&session) else {
        return Err(laravel::abort_with(
            401,
            "Sesi verifikasi 2FA kedaluwarsa. Silakan masuk lagi.",
        ));
    };
    if let Err(galat) = actions::verifikasi_dua_faktor(tantangan.user_id, &form.code).await {
        dua_faktor::catat_gagal(&session);
        return Err(galat);
    }
    let user = User::find(tantangan.user_id)
        .await?
        .filter(|user| user.is_active)
        .ok_or_else(|| laravel::abort_with(401, "Sesi verifikasi 2FA tidak valid. Silakan masuk lagi."))?;
    auth.login(&user).remember(tantangan.ingat).await?;
    dua_faktor::bersihkan(&session);
    Ok(Json(json!({ "user": actions::aman(&user) })))
}

#[laravel::input]
#[validate(anyone)]
pub struct LupaSandi {
    #[transform(lowercase)]
    #[validate(required, email, max_length(160))]
    pub email: String,
}

/// POST minta kode pemulihan. Jawaban selalu sama (anti-enumerasi, paritas lama).
pub async fn lupa_sandi(Valid(form): Valid<LupaSandi>) -> laravel::Result<Json<Value>> {
    let hasil = actions::minta_pemulihan(&form.email).await?;
    Ok(Json(serde_json::to_value(&hasil).unwrap_or(Value::Null)))
}

#[laravel::input]
#[validate(anyone)]
pub struct KodePulih {
    #[transform(lowercase)]
    #[validate(required, email, max_length(160))]
    pub email: String,
    #[validate(required, max_length(200))]
    pub challenge_id: String,
    #[validate(required, max_length(6))]
    pub code: String,
}

/// POST periksa kode pemulihan sebelum form sandi baru dibuka (kode tidak hangus).
pub async fn periksa_kode_pulih(Valid(form): Valid<KodePulih>) -> laravel::Result<Json<Value>> {
    actions::periksa_kode_pulih(&form.email, &form.challenge_id, &form.code).await?;
    Ok(Json(json!({ "valid": true })))
}

#[laravel::input]
#[validate(anyone)]
pub struct AturUlangSandi {
    #[transform(lowercase)]
    #[validate(required, email, max_length(160))]
    pub email: String,
    #[validate(required, max_length(200))]
    pub challenge_id: String,
    #[validate(required, max_length(6))]
    pub code: String,
    #[validate(required, password, confirmed)]
    pub new_password: Password,
}

/// POST atur ulang kata sandi dengan kode pemulihan.
pub async fn atur_ulang_sandi(Valid(form): Valid<AturUlangSandi>) -> laravel::Result<Json<Value>> {
    actions::atur_ulang_sandi(&form.email, &form.challenge_id, &form.code, &form.new_password).await?;
    Ok(Json(json!({ "success": true })))
}

/// GET konfigurasi Google: client id + nonce (cookie httpOnly), paritas lama.
/// Bila client id kosong: keduanya null dan klien menyembunyikan tombol Google.
pub async fn konfigurasi_google() -> laravel::Result<Response> {
    let client_id = laravel::config()
        .section::<Identitas>()
        .google_client_id
        .clone()
        .unwrap_or_default();
    let client_id = client_id.trim().to_owned();
    if client_id.is_empty() {
        return Ok(Json(json!({ "clientId": null, "nonce": null })).into_response());
    }
    let nonce = laravel::str::random(64);
    let cookie = Cookie::new(COOKIE_NONCE_GOOGLE, &nonce)
        .http_only(true)
        .same_site(SameSite::Lax)
        .path("/auth")
        .max_age(10.minutes());
    Ok(Json(json!({ "clientId": client_id, "nonce": nonce }))
        .into_response()
        .with_cookie(cookie))
}

fn mode_bawaan() -> String {
    "login".to_owned()
}

#[laravel::input]
#[validate(anyone)]
pub struct Google {
    #[validate(required, max_length(10000))]
    pub credential: String,
    #[serde(default = "mode_bawaan")]
    #[validate(one_of(["login", "register"]))]
    pub mode: String,
}

/// POST credential Google: butuh cookie nonce dari [`konfigurasi_google`]. Hasilnya
/// sesi masuk, atau challenge verifikasi email untuk tautan akun lama.
pub async fn google(auth: Auth<User>, form: ValidRequest<Google>) -> laravel::Result<Response> {
    let Some(nonce) = form.request().cookie(COOKIE_NONCE_GOOGLE) else {
        return Err(laravel::abort_with(401, "Sesi Google berakhir. Muat ulang halaman."));
    };
    let mode = domain::google::ModeGoogle::dari_str(&form.mode);
    match actions::masuk_google(&form.credential, &nonce, mode).await? {
        HasilAkhir::Pengguna(user) => {
            auth.login(&user).await?;
            Ok(Json(json!({ "user": actions::aman(&user) }))
                .into_response()
                .without_cookie(COOKIE_NONCE_GOOGLE))
        }
        HasilAkhir::PerluVerifikasi(hasil) => Ok(Json(serde_json::to_value(&hasil).unwrap_or(Value::Null))
            .into_response()
            .without_cookie(COOKIE_NONCE_GOOGLE)),
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct GantiSandi {
    #[serde(default)]
    pub current_password: Option<Password>,
    #[validate(required, password, confirmed)]
    pub new_password: Password,
}

/// PATCH ganti sandi sendiri: periksa sandi lama bila akun bersandi sendiri, perbarui
/// lewat framework (sesi saat ini tetap sah, sesi lain gugur), tandai sandi diatur.
pub async fn ganti_sandi(auth: Auth<User>, Valid(form): Valid<GantiSandi>) -> laravel::Result<Json<Value>> {
    let Some(user) = auth.user().await? else {
        return Err(laravel::abort_with(401, "Sesi tidak valid"));
    };
    actions::periksa_ganti_sandi(&user, form.current_password.as_ref()).await?;
    auth.update_password(&form.new_password).await?;
    actions::tandai_sandi_diatur(user.id).await?;
    Ok(Json(json!({ "success": true })))
}

/// POST terbitkan token SSO untuk aplikasi ekosistem (sesi aktif wajib).
pub async fn terbitkan_sso(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Json<actions::HasilTokenSso>> {
    let user_agent = request.header("user-agent").unwrap_or("");
    let hasil = actions::terbitkan_token_sso(user.id, domain::sso::APLIKASI_BAWAAN, user_agent).await?;
    Ok(Json(hasil))
}

#[laravel::input]
#[validate(anyone)]
pub struct TukarSso {
    #[validate(required, max_length(200))]
    pub token: String,
}

/// POST tukar token SSO menjadi sesi. (Lama mengembalikan token akses/refresh;
/// kini sesi framework — lihat PERUBAHAN usulan di CATATAN.)
pub async fn tukar_sso(auth: Auth<User>, Valid(form): Valid<TukarSso>) -> laravel::Result<Json<Value>> {
    let (user, app_id) = actions::tukar_token_sso(&form.token).await?;
    auth.login(&user).await?;
    Ok(Json(json!({ "user": actions::aman(&user), "appId": app_id })))
}
