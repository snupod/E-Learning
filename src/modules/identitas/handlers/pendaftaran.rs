//! Handler pendaftaran: kirim OTP, daftar, verifikasi email challenge, kirim ulang kode.

use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::prelude::*;
use serde_json::{Value, json};

use super::super::actions::{self, HasilAkhir};
use super::super::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct KirimOtp {
    #[transform(lowercase)]
    #[validate(required, email, max_length(160))]
    pub email: String,
    #[validate(max_length(80))]
    pub name: Option<String>,
}

/// POST kirim OTP pendaftaran ke email yang belum terdaftar.
pub async fn kirim_otp(Valid(form): Valid<KirimOtp>) -> laravel::Result<Json<Value>> {
    actions::kirim_otp_daftar(&form.email, form.name.as_deref()).await?;
    Ok(Json(json!({
        "success": true,
        "message": "Kode OTP verifikasi telah dikirim ke email Anda",
    })))
}

#[laravel::input]
#[validate(anyone)]
pub struct Daftar {
    #[validate(required, max_length(80))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(160))]
    pub email: String,
    #[validate(required, password)]
    pub password: Password,
    #[validate(max_length(6))]
    pub otp: Option<String>,
}

/// POST pendaftaran. Dengan OTP langsung masuk sesi; tanpa OTP data ditunda di
/// challenge dan klien diarahkan ke verifikasi email `POST /auth/email/verify`.
pub async fn daftar(auth: Auth<User>, Valid(form): Valid<Daftar>) -> laravel::Result<Response> {
    match actions::daftar(&form.name, &form.email, &form.password, form.otp.as_deref()).await? {
        HasilAkhir::Pengguna(user) => {
            auth.login(&user).await?;
            Ok(Json(json!({ "user": actions::aman(&user) })).into_response())
        }
        HasilAkhir::PerluVerifikasi(hasil) => {
            Ok(Json(serde_json::to_value(&hasil).unwrap_or(Value::Null)).into_response())
        }
    }
}

#[laravel::input]
#[validate(anyone)]
pub struct VerifikasiEmail {
    #[validate(required, max_length(200))]
    pub challenge_id: String,
    #[validate(required, max_length(6))]
    pub code: String,
}

/// POST verifikasi kode challenge — sukses berarti akun jadi (atau tautan Google jadi)
/// dan pemanggil masuk sesi.
pub async fn verifikasi_email(auth: Auth<User>, Valid(form): Valid<VerifikasiEmail>) -> laravel::Result<Response> {
    let user = actions::verifikasi_email(&form.challenge_id, &form.code).await?;
    auth.login(&user).await?;
    Ok(Json(json!({ "user": actions::aman(&user) })).into_response())
}

#[laravel::input]
#[validate(anyone)]
pub struct KirimUlang {
    #[validate(required, max_length(200))]
    pub challenge_id: String,
}

/// POST kirim ulang kode challenge (jeda 60 detik dan batas kirim di domain/aksi).
pub async fn kirim_ulang(Valid(form): Valid<KirimUlang>) -> laravel::Result<Json<Value>> {
    let hasil = actions::kirim_ulang_kode(&form.challenge_id).await?;
    Ok(Json(serde_json::to_value(&hasil).unwrap_or(Value::Null)))
}
