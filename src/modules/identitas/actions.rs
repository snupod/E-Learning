//! Kasus pakai modul identitas (paritas perilaku `apps/api/src/modules/auth` +
//! `modules/users` lama): OTP pendaftaran, pendaftaran tertunda lewat challenge,
//! verifikasi email, masuk/keluar sesi, pemulihan sandi, Google, profil, admin pengguna,
//! dan token SSO.
//!
//! Handler hanya menerjemahkan HTTP; aturan waktunya di `domain/`, klaim atomik
//! (increment percobaan lalu hapus/klaim kondisional) dan I/O (sandi, email) di sini.
//! Sesi memakai guard sesi framework — tidak ada token refresh/JWT (keputusan migrasi).

use laravel::db::Json;
use laravel::hash::{Password, PasswordHash, check, make};
use laravel::http::client;
use laravel::mail::{self, Message};
use laravel::model::{create, update};
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::time::Duration;

use super::domain;
use super::models::{ApiToken, AuthOtp, EmailChallenge, Role, SsoToken, TwoFactorAuthentication, User};
use crate::adaptor::galat::ke_galat_framework;
use crate::adaptor::waktu::sekarang;
use crate::config::identitas::Identitas;
use crate::kernel::galat::{Galat, JenisGalat};

type Hasil<T> = laravel::Result<T>;

fn galat(jenis: JenisGalat, pesan: &str) -> laravel::Error {
    ke_galat_framework(Galat::baru(jenis, pesan.to_string()))
}

fn dengan_status(status: u16, pesan: &str) -> laravel::Error {
    laravel::abort_with(status, pesan.to_string())
}

fn tidak_valid(pesan: &str) -> laravel::Error {
    galat(JenisGalat::TidakValid, pesan)
}

fn konflik(pesan: &str) -> laravel::Error {
    galat(JenisGalat::Konflik, pesan)
}

// ---------------------------------------------------------------------------
// DTO aman (paritas SafeUser lama: tanpa hash sandi/subject)
// ---------------------------------------------------------------------------

/// Representasi pengguna yang aman dikirim ke klien (paritas `SafeUser` lama).
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PenggunaAman {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub role: String,
    pub bio: String,
    pub avatar_url: String,
    pub is_active: bool,
    pub has_user_password: bool,
    pub created_at: Timestamp,
}

/// Petakan model ke DTO aman. Dipakai semua respons pengguna.
pub fn aman(user: &User) -> PenggunaAman {
    PenggunaAman {
        id: user.id,
        name: user.name.clone(),
        email: user.email.clone(),
        role: user.role.sebagai_str().to_owned(),
        bio: user.bio.clone(),
        avatar_url: user.avatar_url.clone(),
        is_active: user.is_active,
        has_user_password: user.password_set,
        created_at: user.created_at,
    }
}

/// Hasil yang memberi tahu klien pendaftaran belum selesai: verifikasi email diperlukan.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HasilVerifikasiEmail {
    pub requires_email_verification: bool,
    pub challenge_id: String,
    pub email: String,
    pub expires_at: Timestamp,
    pub resend_available_at: Timestamp,
}

/// Hasil akhir pendaftaran/masuk Google: pengguna jadi, atau challenge verifikasi.
pub enum HasilAkhir {
    Pengguna(User),
    PerluVerifikasi(HasilVerifikasiEmail),
}

// ---------------------------------------------------------------------------
// Helper rahasia, hash, kode acak, email
// ---------------------------------------------------------------------------

/// Kunci rahasia aplikasi untuk HMAC token/kode. Tanpa `APP_KEY` hash tidak aman.
fn kunci() -> Hasil<String> {
    laravel::config()
        .app
        .key
        .clone()
        .ok_or_else(|| galat(JenisGalat::Sistem, "APP_KEY belum diatur; hash token tidak aman"))
}

fn hash_token(teks: &str) -> Hasil<String> {
    Ok(domain::sandi::hmac_sha256_hex(&kunci()?, &["token", teks]))
}

fn hash_kode(kode: &str) -> Hasil<String> {
    Ok(domain::sandi::hmac_sha256_hex(&kunci()?, &["kode", kode]))
}

fn hash_kode_tantangan(challenge_id: &str, kode: &str) -> Hasil<String> {
    Ok(domain::sandi::hmac_sha256_hex(
        &kunci()?,
        &["kode-tantangan", challenge_id, kode],
    ))
}

/// Kode verifikasi 6 digit dari keluaran acak framework (digit tersaring dari
/// alfanumerik acak; tiap digit terdistribusi serbasama dalam 0–9).
fn kode_acak() -> String {
    loop {
        let digit: String = laravel::str::random(64)
            .chars()
            .filter(|c| c.is_ascii_digit())
            .take(6)
            .collect();
        if digit.len() == 6 {
            return digit;
        }
    }
}

fn token_acak(panjang: usize) -> String {
    laravel::str::random(panjang)
}

/// Kirim kode ke email (teks polos; kode adalah isi utamanya, paritas isi lama).
async fn kirim_kode(email: &str, kode: &str, subjek: &str, intro: &str) -> Hasil<()> {
    let badan = format!(
        "{intro}\n\n{kode}\n\nKode berlaku selama 10 menit.\nJika Anda tidak meminta kode ini, abaikan email ini dan jangan berikan kode kepada siapa pun."
    );
    mail::to(email)
        .send(Message::new().subject(subjek.to_owned()).text(badan))
        .await
        .map(|_| ())
}

fn gagal_kirim(pesan: &str) -> laravel::Error {
    dengan_status(503, pesan)
}

// ---------------------------------------------------------------------------
// Pengguna dasar
// ---------------------------------------------------------------------------

async fn ada_email(email: &str) -> Hasil<bool> {
    let pengguna = User::first_where(User::email.eq(email)).await?;
    Ok(pengguna.is_some())
}

async fn cari_email(email: &str) -> Hasil<Option<User>> {
    let pengguna = User::first_where(User::email.eq(email)).await?;
    Ok(pengguna)
}

/// Pengguna saya (paritas `GET users/me` + `GET auth/me` lama).
pub async fn pengguna_saya(user_id: u64) -> Hasil<PenggunaAman> {
    let user = User::find(user_id)
        .await?
        .ok_or_else(|| galat(JenisGalat::TidakAda, "User tidak ditemukan"))?;
    Ok(aman(&user))
}

fn validasi_nama(nama: &str) -> Hasil<String> {
    let bersih = nama.trim().to_owned();
    if bersih.chars().count() < 2 {
        return Err(tidak_valid("Nama minimal 2 karakter"));
    }
    if !domain::akun::nama_valid(&bersih) {
        return Err(tidak_valid("Nama maksimal 80 karakter"));
    }
    Ok(bersih)
}

fn validasi_sandi(sandi: &str) -> Hasil<()> {
    if sandi.len() < 8 {
        return Err(tidak_valid("Password minimal 8 karakter"));
    }
    if !domain::akun::sandi_valid(sandi) {
        return Err(tidak_valid("Password maksimal 72 karakter"));
    }
    Ok(())
}

/// Buat akun terverifikasi (sesudah OTP/challenge/Google teratasi).
async fn buat_akun_terverifikasi(
    name: &str,
    email: &str,
    password_hash: PasswordHash,
    google_subject: Option<String>,
    password_set: bool,
) -> Hasil<User> {
    let kini = sekarang();
    let user = create!(User {
        name,
        email,
        email_verified_at: kini,
        password: password_hash,
        google_subject,
        password_set,
        role: Role::Student,
    })
    .await?;
    Ok(user)
}

// ---------------------------------------------------------------------------
// OTP pendaftaran (auth_otps, purpose register)
// ---------------------------------------------------------------------------

/// Kirim OTP pendaftaran. Konflik bila email sudah terdaftar (paritas lama).
pub async fn kirim_otp_daftar(email: &str, name: Option<&str>) -> Hasil<()> {
    let email = domain::akun::normalisasi_email(email);
    if ada_email(&email).await? {
        return Err(konflik("Email sudah terdaftar"));
    }
    let kode = kode_acak();
    let berakhir = domain::otp::berakhir_pada(sekarang());
    let hash = hash_kode(&kode)?;
    let baris = match AuthOtp::first_where(AuthOtp::email.eq(&email) & AuthOtp::purpose.eq(domain::otp::TUJUAN_DAFTAR))
        .await?
    {
        Some(mut lama) => {
            update!(lama {
                code_hash: &hash,
                expires_at: berakhir,
                attempts: 0_i64
            })
            .await?;
            lama
        }
        None => {
            create!(AuthOtp {
                email: &email,
                code_hash: &hash,
                purpose: domain::otp::TUJUAN_DAFTAR,
                expires_at: berakhir,
            })
            .await?
        }
    };

    let sapaan = name.unwrap_or("Pengguna Arjuna Insight");
    if let Err(error) = kirim_kode(
        &email,
        &kode,
        "Kode verifikasi email",
        &format!("Halo {sapaan}, gunakan kode OTP berikut untuk memverifikasi email Anda:"),
    )
    .await
    {
        tracing::warn!(error = %error, "gagal mengirim OTP pendaftaran; baris OTP dihapus");
        let _ = AuthOtp::query()
            .filter(AuthOtp::id.eq(baris.id) & AuthOtp::code_hash.eq(&hash))
            .delete()
            .await;
        return Err(gagal_kirim("Email verifikasi gagal dikirim. Silakan coba lagi."));
    }
    Ok(())
}

/// Verifikasi dan klaim OTP secara atomik: hitung percobaan dulu, lalu hapus baris
/// hanya bila kode cocok (paritas `verifyOtp` lama — sekali pakai, salah tetap dihitung).
pub async fn verifikasi_dan_klaim_otp(email: &str, kode: &str, purpose: &str) -> Hasil<()> {
    let email = domain::akun::normalisasi_email(email);
    let kini = sekarang();
    let Some(baris) = AuthOtp::first_where(AuthOtp::email.eq(&email) & AuthOtp::purpose.eq(purpose)).await? else {
        return Err(tidak_valid(
            "Kode OTP tidak ditemukan, kedaluwarsa, atau batas percobaan habis. Silakan kirim ulang kode.",
        ));
    };

    let terhitung = AuthOtp::query()
        .filter(
            AuthOtp::id.eq(baris.id) & AuthOtp::expires_at.gt(kini) & AuthOtp::attempts.lt(domain::otp::MAKS_PERCOBAAN),
        )
        .increment(AuthOtp::attempts, 1)
        .await?;
    if terhitung == 0 {
        return Err(tidak_valid(
            "Kode OTP tidak ditemukan, kedaluwarsa, atau batas percobaan habis. Silakan kirim ulang kode.",
        ));
    }

    let hash = hash_kode(kode.trim())?;
    let terklaim = AuthOtp::query()
        .filter(
            AuthOtp::id.eq(baris.id)
                & AuthOtp::code_hash.eq(&hash)
                & AuthOtp::expires_at.gt(kini)
                & AuthOtp::attempts.le(domain::otp::MAKS_PERCOBAAN),
        )
        .delete()
        .await?;
    if terklaim == 0 {
        return Err(tidak_valid("Kode OTP yang Anda masukkan salah atau sudah digunakan"));
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Pendaftaran + challenge email
// ---------------------------------------------------------------------------

struct BahanTantangan {
    email: String,
    name: Option<String>,
    password_hash: Option<String>,
    google_subject: Option<String>,
    user_id: Option<u64>,
}

/// Buat challenge baru (batas 3 aktif per email, paritas lama) dan kirim kodenya.
async fn buat_tantangan(bahan: BahanTantangan) -> Hasil<HasilVerifikasiEmail> {
    let kini = sekarang();
    let jumlah_aktif = EmailChallenge::query()
        .filter(EmailChallenge::email.eq(&bahan.email) & EmailChallenge::expires_at.gt(kini))
        .count()
        .await?;
    if !domain::challenge::boleh_buat_baru(jumlah_aktif as i64) {
        return Err(dengan_status(429, "Terlalu banyak permintaan kode. Coba lagi nanti."));
    }

    let challenge_id = token_acak(64);
    let kode = kode_acak();
    let jadwal = domain::challenge::jadwal_dari(kini);
    let buat = create!(EmailChallenge {
        token_hash: &hash_token(&challenge_id)?,
        email: &bahan.email,
        code_hash: &hash_kode_tantangan(&challenge_id, &kode)?,
        name: bahan.name.as_deref(),
        password_hash: bahan.password_hash.as_deref(),
        google_subject: bahan.google_subject.as_deref(),
        user_id: bahan.user_id,
        code_expires_at: jadwal.kode_berakhir,
        resend_available_at: jadwal.kirim_ulang_pada,
        expires_at: jadwal.sesi_berakhir,
    })
    .await?;

    if let Err(error) = kirim_kode(
        &bahan.email,
        &kode,
        "Kode verifikasi email",
        "Gunakan kode berikut untuk memverifikasi email Anda:",
    )
    .await
    {
        tracing::warn!(error = %error, "gagal mengirim kode challenge; challenge dihapus");
        let _ = EmailChallenge::query()
            .filter(EmailChallenge::id.eq(buat.id))
            .delete()
            .await;
        return Err(gagal_kirim("Email verifikasi gagal dikirim. Silakan coba lagi."));
    }

    Ok(HasilVerifikasiEmail {
        requires_email_verification: true,
        challenge_id,
        email: bahan.email,
        expires_at: jadwal.kode_berakhir,
        resend_available_at: jadwal.kirim_ulang_pada,
    })
}

/// Pendaftaran publik (paritas `register` lama): dengan OTP pendaftaran langsung jadi
/// akun terverifikasi; tanpa OTP, data ditunda di challenge sampai kode diverifikasi.
pub async fn daftar(name: &str, email: &str, password: &Password, otp: Option<&str>) -> Hasil<HasilAkhir> {
    let email = domain::akun::normalisasi_email(email);
    let name = validasi_nama(name)?;
    validasi_sandi(password.as_str())?;
    if ada_email(&email).await? {
        return Err(konflik("Email sudah terdaftar"));
    }

    if let Some(kode) = otp {
        verifikasi_dan_klaim_otp(&email, kode, domain::otp::TUJUAN_DAFTAR).await?;
        let hash = make(password.as_str()).await?;
        let user = buat_akun_terverifikasi(&name, &email, hash, None, true).await?;
        return Ok(HasilAkhir::Pengguna(user));
    }

    let hash = make(password.as_str()).await?;
    let hasil = buat_tantangan(BahanTantangan {
        email: email.clone(),
        name: Some(name),
        password_hash: Some(hash.into_string()),
        google_subject: None,
        user_id: None,
    })
    .await?;
    Ok(HasilAkhir::PerluVerifikasi(hasil))
}

/// Verifikasi kode challenge (paritas `verifyEmail` lama; klaim atomik hapus baris):
/// pendaftaran tertunda menjadi akun, tautan Google menautkan akun yang ada.
pub async fn verifikasi_email(challenge_id: &str, kode: &str) -> Hasil<User> {
    let kini = sekarang();
    let token_hash = hash_token(challenge_id)?;
    let kedaluwarsa = || dengan_status(401, "Kode kedaluwarsa atau batas percobaan habis. Mulai lagi.");

    let baris = EmailChallenge::first_where(EmailChallenge::token_hash.eq(&token_hash))
        .await?
        .ok_or_else(kedaluwarsa)?;

    let terhitung = EmailChallenge::query()
        .filter(
            EmailChallenge::token_hash.eq(&token_hash)
                & EmailChallenge::expires_at.gt(kini)
                & EmailChallenge::code_expires_at.gt(kini)
                & EmailChallenge::attempts.lt(domain::challenge::MAKS_PERCOBAAN),
        )
        .increment(EmailChallenge::attempts, 1)
        .await?;
    if terhitung == 0 {
        return Err(kedaluwarsa());
    }

    let hash = hash_kode_tantangan(challenge_id, kode.trim())?;
    let terklaim = EmailChallenge::query()
        .filter(
            EmailChallenge::id.eq(baris.id)
                & EmailChallenge::code_hash.eq(&hash)
                & EmailChallenge::attempts.le(domain::challenge::MAKS_PERCOBAAN)
                & EmailChallenge::code_expires_at.gt(kini),
        )
        .delete()
        .await?;
    if terklaim == 0 {
        return Err(dengan_status(401, "Kode verifikasi salah atau sudah digunakan"));
    }

    let user = if let (Some(user_id), Some(subject)) = (baris.user_id, baris.google_subject.clone()) {
        // Tautan Google: akun harus ada, email sama, aktif; subject hanya terisi bila
        // kosong atau sudah sama (klaim kondisional, paritas `linkGoogle` lama).
        let target = User::find(user_id)
            .await?
            .ok_or_else(|| dengan_status(401, "Akun tidak valid"))?;
        if target.email != baris.email {
            return Err(dengan_status(401, "Akun tidak valid"));
        }
        if !target.is_active {
            return Err(galat(JenisGalat::TidakBerizin, "Akun dinonaktifkan"));
        }
        let kena = User::query()
            .filter(User::id.eq(user_id) & (User::google_subject.is_null() | User::google_subject.eq(subject.clone())))
            .update()
            .google_subject(Some(subject))
            .email_verified_at(Some(kini))
            .await?;
        if kena == 0 {
            return Err(konflik("Akun tidak dapat dihubungkan dengan Google"));
        }
        User::find(user_id)
            .await?
            .ok_or_else(|| galat(JenisGalat::Sistem, "Akun pengguna hilang sesudah tautan"))?
    } else {
        let name = baris
            .name
            .clone()
            .ok_or_else(|| galat(JenisGalat::Sistem, "Data challenge pendaftaran tidak lengkap"))?;
        let hash_teks = baris
            .password_hash
            .clone()
            .ok_or_else(|| galat(JenisGalat::Sistem, "Data challenge pendaftaran tidak lengkap"))?;
        buat_akun_terverifikasi(
            &name,
            &baris.email,
            PasswordHash::from(hash_teks),
            baris.google_subject.clone(),
            baris.google_subject.is_none(),
        )
        .await?
    };

    if !user.is_active {
        return Err(galat(JenisGalat::TidakBerizin, "Akun dinonaktifkan"));
    }
    Ok(user)
}

/// Kirim ulang kode challenge (paritas `resendEmailCode` lama): kondisional atomik,
/// dan kegagalan kirim mengembalikan jeda & jumlah kirim seperti semula.
pub async fn kirim_ulang_kode(challenge_id: &str) -> Hasil<HasilVerifikasiEmail> {
    let kini = sekarang();
    let jadwal = domain::challenge::jadwal_dari(kini);
    let token_hash = hash_token(challenge_id)?;
    let kode = kode_acak();
    let hash_baru = hash_kode_tantangan(challenge_id, &kode)?;

    let kena = EmailChallenge::query()
        .filter(
            EmailChallenge::token_hash.eq(&token_hash)
                & EmailChallenge::expires_at.gt(jadwal.kode_berakhir)
                & EmailChallenge::attempts.lt(domain::challenge::MAKS_PERCOBAAN)
                & EmailChallenge::send_count.lt(domain::challenge::MAKS_KIRIM)
                & EmailChallenge::resend_available_at.le(kini),
        )
        .update()
        .code_hash(&hash_baru)
        .code_expires_at(jadwal.kode_berakhir)
        .resend_available_at(jadwal.kirim_ulang_pada)
        .increment(EmailChallenge::send_count, 1)
        .await?;
    if kena == 0 {
        return Err(dengan_status(
            429,
            "Tunggu sebelum mengirim ulang, atau mulai pendaftaran lagi jika sesi berakhir.",
        ));
    }

    let baris = EmailChallenge::first_where(EmailChallenge::token_hash.eq(&token_hash))
        .await?
        .ok_or_else(|| galat(JenisGalat::Sistem, "Challenge hilang sesudah kirim ulang"))?;

    if let Err(error) = kirim_kode(
        &baris.email,
        &kode,
        "Kode verifikasi email",
        "Gunakan kode berikut untuk memverifikasi email Anda:",
    )
    .await
    {
        tracing::warn!(error = %error, "gagal mengirim ulang kode; perubahan dikembalikan");
        let _ = EmailChallenge::query()
            .filter(EmailChallenge::id.eq(baris.id) & EmailChallenge::code_hash.eq(&hash_baru))
            .update()
            .resend_available_at(kini)
            .decrement(EmailChallenge::send_count, 1)
            .await;
        return Err(gagal_kirim("Email verifikasi gagal dikirim. Silakan coba lagi."));
    }

    Ok(HasilVerifikasiEmail {
        requires_email_verification: true,
        challenge_id: challenge_id.to_owned(),
        email: baris.email,
        expires_at: baris.code_expires_at,
        resend_available_at: baris.resend_available_at,
    })
}

// ---------------------------------------------------------------------------
// Pemulihan kata sandi (di atas auth_otps, purpose reset:<hash>)
// ---------------------------------------------------------------------------

/// Hasil permintaan pemulihan: challenge id selalu diberikan (paritas anti-enumerasi).
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HasilPemulihan {
    pub challenge_id: String,
    pub message: String,
}

/// Minta kode pemulihan (paritas `password/forgot` lama). Jawaban selalu sama,
/// termasuk bila email tak terdaftar/nonaktif/batas tercapai.
pub async fn minta_pemulihan(email: &str) -> Hasil<HasilPemulihan> {
    let email = domain::akun::normalisasi_email(email);
    let challenge_id = token_acak(64);
    let hasil = HasilPemulihan {
        challenge_id: challenge_id.clone(),
        message: domain::akun::PESAN_PEMULIHAN.to_owned(),
    };
    let kini = sekarang();

    let jumlah_aktif = AuthOtp::query()
        .filter(AuthOtp::email.eq(&email) & AuthOtp::purpose.starts_with("reset:") & AuthOtp::expires_at.gt(kini))
        .count()
        .await?;
    let pengguna = cari_email(&email).await?;
    let boleh = domain::akun::boleh_minta_pemulihan(
        jumlah_aktif as i64,
        pengguna.is_some(),
        pengguna.as_ref().is_some_and(|user| user.is_active),
    );
    if !boleh {
        return Ok(hasil);
    }
    let pengguna = pengguna.expect("sudah diperiksa ada oleh boleh_minta_pemulihan");

    let kode = kode_acak();
    let tujuan = domain::otp::tujuan_pemulihan(&hash_token(&challenge_id)?);
    let buat = create!(AuthOtp {
        email: &email,
        code_hash: &hash_kode(&kode)?,
        purpose: &tujuan,
        expires_at: domain::otp::berakhir_pada(kini),
    })
    .await?;

    if let Err(error) = kirim_kode(
        &email,
        &kode,
        "Kode pemulihan kata sandi",
        &format!(
            "Halo {}, gunakan kode berikut untuk mengatur ulang kata sandi Anda:",
            pengguna.name
        ),
    )
    .await
    {
        tracing::warn!(error = %error, "gagal mengirim kode pemulihan; baris OTP dihapus");
        let _ = AuthOtp::query().filter(AuthOtp::id.eq(buat.id)).delete().await;
        return Err(gagal_kirim("Email pemulihan belum dapat dikirim. Silakan coba lagi."));
    }
    Ok(hasil)
}

fn tujuan_pemulihan_untuk(challenge_id: &str) -> Hasil<String> {
    Ok(domain::otp::tujuan_pemulihan(&hash_token(challenge_id)?))
}

/// Periksa kode pemulihan tanpa mengonsumsinya (paritas `password/reset/verify` lama):
/// percobaan tetap dihitung, baris dipertahankan untuk klaim berikutnya.
pub async fn periksa_kode_pulih(email: &str, challenge_id: &str, kode: &str) -> Hasil<()> {
    let email = domain::akun::normalisasi_email(email);
    let tujuan = tujuan_pemulihan_untuk(challenge_id)?;
    let kini = sekarang();
    let habis = || tidak_valid("Kode pemulihan kedaluwarsa atau batas percobaan habis. Silakan kirim ulang kode.");

    let baris = AuthOtp::first_where(AuthOtp::email.eq(&email) & AuthOtp::purpose.eq(&tujuan))
        .await?
        .ok_or_else(habis)?;

    let terhitung = AuthOtp::query()
        .filter(
            AuthOtp::id.eq(baris.id) & AuthOtp::expires_at.gt(kini) & AuthOtp::attempts.lt(domain::otp::MAKS_PERCOBAAN),
        )
        .increment(AuthOtp::attempts, 1)
        .await?;
    if terhitung == 0 {
        return Err(habis());
    }

    let terbaru = AuthOtp::find(baris.id).await?.ok_or_else(habis)?;
    if terbaru.code_hash != hash_kode(kode.trim())? {
        return Err(tidak_valid("Kode pemulihan yang Anda masukkan salah"));
    }
    Ok(())
}

/// Atur ulang kata sandi (paritas `password/reset` lama): klaim kode, perbarui sandi,
/// hapus semua kode pemulihan email itu. Sesi lain framework gugur otomatis karena
/// hash sandi berubah (sidik jari sesi), tanpa menyentuh tabel sesi framework.
pub async fn atur_ulang_sandi(email: &str, challenge_id: &str, kode: &str, sandi_baru: &Password) -> Hasil<()> {
    let email = domain::akun::normalisasi_email(email);
    validasi_sandi(sandi_baru.as_str())?;
    let tujuan = tujuan_pemulihan_untuk(challenge_id)?;
    verifikasi_dan_klaim_otp(&email, kode, &tujuan).await?;

    let mut user = cari_email(&email)
        .await?
        .filter(|user| user.is_active)
        .ok_or_else(|| tidak_valid("Permintaan pemulihan tidak valid"))?;
    let hash = make(sandi_baru.as_str()).await?;
    update!(user {
        password: hash,
        password_set: true
    })
    .await?;

    AuthOtp::query()
        .filter(AuthOtp::email.eq(&email) & AuthOtp::purpose.starts_with("reset:"))
        .delete()
        .await?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Ganti kata sandi pengguna masuk
// ---------------------------------------------------------------------------

/// Periksa syarat ganti sandi (paritas `changePassword` lama): akun bersandi sendiri
/// wajib sandi lama benar; akun Google murni boleh langsung mengatur.
pub async fn periksa_ganti_sandi(user: &User, sandi_lama: Option<&Password>) -> Hasil<()> {
    let cocok = if user.password_set {
        match sandi_lama {
            Some(sandi) => check(sandi.as_str(), &user.password).await,
            None => false,
        }
    } else {
        false
    };
    if !domain::akun::boleh_ganti_sandi(user.password_set, cocok) {
        return Err(dengan_status(401, "Password saat ini salah"));
    }
    Ok(())
}

/// Tandai sandi sudah diatur sendiri — dipanggil sesudah hash sandi diperbarui lewat
/// mekanisme framework (`update_password`) oleh handler, supaya sesi saat ini tetap sah.
pub async fn tandai_sandi_diatur(user_id: u64) -> Hasil<()> {
    let mut user = User::find(user_id)
        .await?
        .ok_or_else(|| galat(JenisGalat::TidakAda, "User tidak ditemukan"))?;
    update!(user { password_set: true }).await?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Google (verifikasi tokeninfo Google; keputusan sesudah profil di domain)
// ---------------------------------------------------------------------------

/// Endpoint validasi ID-token Google: Google memeriksa tanda tangan, penerbit,
/// dan kedaluwarsa di sisinya; kita memeriksa responsnya (aud, iss, exp, nonce).
const URL_TOKENINFO_GOOGLE: &str = "https://oauth2.googleapis.com/tokeninfo";
const PESAN_GOOGLE_TIDAK_VALID: &str = "Login Google tidak valid. Silakan coba lagi.";
const PESAN_GOOGLE_TAK_TERHUBUNG: &str = "Verifikasi Google tidak dapat dihubungi. Silakan coba lagi.";

/// Klaim teks dari JSON tokeninfo; klaim hilang/bukan teks menjadi kosong.
fn teks_klaim(nilai: &Value, kunci: &str) -> String {
    nilai[kunci].as_str().unwrap_or("").to_owned()
}

/// Klaim angka dari JSON tokeninfo: tokeninfo mengirim `exp` sebagai teks,
/// JWT asli sebagai angka — keduanya diterima.
fn angka_klaim(nilai: &Value, kunci: &str) -> Option<i64> {
    let klaim = &nilai[kunci];
    klaim
        .as_i64()
        .or_else(|| klaim.as_str().and_then(|teks| teks.trim().parse().ok()))
}

/// Klaim boolean dari JSON tokeninfo: tokeninfo mengirim `email_verified`
/// sebagai teks `"true"`/`"false"`, JWT asli sebagai boolean — keduanya diterima.
fn boolean_klaim(nilai: &Value, kunci: &str) -> bool {
    let klaim = &nilai[kunci];
    klaim.as_bool().unwrap_or(false) || klaim.as_str().is_some_and(|teks| teks == "true")
}

/// Verifikasi kredensial Google lewat endpoint tokeninfo Google (paritas
/// `GoogleIdentityService.verify` lama yang memakai `verifyIdToken` lokal):
/// Google memvalidasi tanda tangan token; di sini diperiksa `aud` sama dengan
/// `GOOGLE_CLIENT_ID`, `iss` Google, `exp` belum lewat, dan `nonce` token sama
/// dengan nonce cookie sesi (ketat: tokeninfo tidak mengembalikan nonce bila
/// token tidak punya — sama seperti lama yang menolak nonce tak ada).
///
/// Beda bentuk dari lama, bukan perilaku: jaringan gagal atau tokeninfo 5xx /
/// tak terbaca dibalas 502 jujur (upstream), sedangkan token ditolak Google
/// (4xx), aud/iss/exp salah dibalas 401 seperti tangkapan semua galat lama.
/// `GOOGLE_CLIENT_ID` kosong = fitur mati jujur 503 konfigurasi (paritas lama).
pub async fn verifikasi_credential_google(credential: &str, nonce: &str) -> Hasil<domain::google::ProfilGoogle> {
    let client_id = laravel::config()
        .section::<Identitas>()
        .google_client_id
        .clone()
        .unwrap_or_default();
    let client_id = client_id.trim();
    if client_id.is_empty() {
        return Err(dengan_status(503, "Login Google belum tersedia"));
    }
    if credential.trim().is_empty() {
        return Err(dengan_status(401, PESAN_GOOGLE_TIDAK_VALID));
    }

    let respons = client::get(URL_TOKENINFO_GOOGLE)
        .query([("id_token", credential)])
        .timeout(Duration::from_secs(5))
        .await
        .map_err(|_| dengan_status(502, PESAN_GOOGLE_TAK_TERHUBUNG))?;
    if !respons.successful() {
        // 4xx: Google menolak token (tanda tangan/kedaluwarsa/bentuk) = kredensial
        // tidak valid. 5xx: gangguan sisi Google = upstream, jangan samarkan.
        return Err(if respons.client_error() {
            dengan_status(401, PESAN_GOOGLE_TIDAK_VALID)
        } else {
            dengan_status(502, PESAN_GOOGLE_TAK_TERHUBUNG)
        });
    }
    let nilai: Value = respons
        .json()
        .map_err(|_| dengan_status(502, "Respons verifikasi Google tidak valid. Silakan coba lagi."))?;

    let tidak_valid = || dengan_status(401, PESAN_GOOGLE_TIDAK_VALID);
    if teks_klaim(&nilai, "aud") != client_id {
        return Err(tidak_valid());
    }
    let iss = teks_klaim(&nilai, "iss");
    if iss != "https://accounts.google.com" && iss != "accounts.google.com" {
        return Err(tidak_valid());
    }
    let exp = angka_klaim(&nilai, "exp").ok_or_else(tidak_valid)?;
    if exp <= sekarang().as_second() {
        return Err(tidak_valid());
    }

    Ok(domain::google::ProfilGoogle {
        subject: teks_klaim(&nilai, "sub"),
        email: teks_klaim(&nilai, "email"),
        email_verified: boolean_klaim(&nilai, "email_verified"),
        name: nilai["name"].as_str().map(str::to_owned),
        nonce_cocok: nilai["nonce"].as_str().is_some_and(|isi| isi == nonce),
    })
}

/// Masuk/daftar/taut Google (paritas `loginWithGoogle` lama). Mengembalikan pengguna
/// yang masuk sesi, atau challenge untuk tautan akun lokal yang ada.
pub async fn masuk_google(credential: &str, nonce: &str, mode: domain::google::ModeGoogle) -> Hasil<HasilAkhir> {
    let profil = verifikasi_credential_google(credential, nonce).await?;
    // Normalisasi email profil seperti layanan lama.
    let email = domain::akun::normalisasi_email(&profil.email);

    let tertaut = User::first_where(User::google_subject.eq(profil.subject.clone())).await?;
    let akun_email = cari_email(&email).await?;
    let konteks = domain::google::KonteksAkunGoogle {
        tertaut_subject: tertaut.as_ref().map(|user| user.is_active),
        akun_email: akun_email
            .as_ref()
            .map(|user| (user.is_active, user.google_subject.clone())),
    };

    match domain::google::nilai(mode, &profil, &konteks) {
        domain::google::KeputusanGoogle::MasukPenggunaAda => {
            Ok(HasilAkhir::Pengguna(tertaut.expect("tertaut ada per keputusan domain")))
        }
        domain::google::KeputusanGoogle::TautkanMelaluiChallenge => {
            let ada = akun_email.expect("akun email ada per keputusan domain");
            let hasil = buat_tantangan(BahanTantangan {
                email: email.clone(),
                name: None,
                password_hash: None,
                google_subject: Some(profil.subject.clone()),
                user_id: Some(ada.id),
            })
            .await?;
            Ok(HasilAkhir::PerluVerifikasi(hasil))
        }
        domain::google::KeputusanGoogle::BuatAkunBaru => {
            let name = domain::google::nama_kandidat(profil.name.as_deref(), &email);
            // Hash acak yang tak akan cocok dengan sandi mana pun (paritas lama).
            let hash = make(token_acak(48)).await?;
            let user = buat_akun_terverifikasi(&name, &email, hash, Some(profil.subject.clone()), false).await?;
            Ok(HasilAkhir::Pengguna(user))
        }
        domain::google::KeputusanGoogle::TolakNonce | domain::google::KeputusanGoogle::TolakProfil => {
            Err(dengan_status(401, "Login Google tidak valid. Silakan coba lagi."))
        }
        domain::google::KeputusanGoogle::TolakAkunNonaktif => {
            Err(galat(JenisGalat::TidakBerizin, "Akun dinonaktifkan"))
        }
        domain::google::KeputusanGoogle::TolakSubjectLain => Err(konflik("Email sudah terhubung ke akun Google lain")),
        domain::google::KeputusanGoogle::TolakBelumTerdaftar => Err(galat(
            JenisGalat::TidakBerizin,
            "Email Google ini belum terdaftar. Buka halaman Daftar lalu klik \"Daftar dengan Google\" untuk membuat akun, atau daftar dengan email & password.",
        )),
    }
}

// ---------------------------------------------------------------------------
// Profil sendiri
// ---------------------------------------------------------------------------

/// Field yang boleh diubah pemiliknya; `None` berarti tidak dikirim (tahan nilai lama).
#[derive(Clone, Debug, Default)]
pub struct UbahProfil {
    pub name: Option<String>,
    pub bio: Option<String>,
    pub avatar_url: Option<String>,
}

/// Ubah profil sendiri (paritas `updateProfile` lama) dengan validasi domain.
pub async fn ubah_profil(user_id: u64, ubah: UbahProfil) -> Hasil<PenggunaAman> {
    let mut user = User::find(user_id)
        .await?
        .ok_or_else(|| galat(JenisGalat::TidakAda, "User tidak ditemukan"))?;
    let mut berubah = false;
    let mut name_baru = user.name.clone();
    let mut bio_baru = user.bio.clone();
    let mut avatar_baru = user.avatar_url.clone();

    if let Some(name) = &ubah.name {
        name_baru = validasi_nama(name)?;
        berubah = true;
    }
    if let Some(bio) = &ubah.bio {
        let bio = bio.trim().to_owned();
        if !domain::akun::bio_valid(&bio) {
            return Err(tidak_valid("Bio maksimal 400 karakter"));
        }
        bio_baru = bio;
        berubah = true;
    }
    if let Some(avatar) = &ubah.avatar_url {
        let avatar = avatar.trim().to_owned();
        if !domain::akun::avatar_valid(&avatar) {
            return Err(tidak_valid("URL avatar tidak valid"));
        }
        avatar_baru = avatar;
        berubah = true;
    }
    if !berubah {
        return Err(tidak_valid("Minimal satu field diisi"));
    }

    update!(user {
        name: &name_baru,
        bio: &bio_baru,
        avatar_url: &avatar_baru
    })
    .await?;
    user.name = name_baru;
    user.bio = bio_baru;
    user.avatar_url = avatar_baru;
    Ok(aman(&user))
}

// ---------------------------------------------------------------------------
// Dua faktor (TOTP RFC 6238 + kode pemulihan sekali pakai)
// ---------------------------------------------------------------------------

/// Rahasia dan URI untuk dimasukkan ke aplikasi authenticator.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HasilSiapDuaFaktor {
    pub secret: String,
    pub otpauth_url: String,
}

/// Status 2FA halaman profil: aktif, atau pengaturan yang belum dikonfirmasi.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatusDuaFaktor {
    pub aktif: bool,
    pub menunggu: Option<HasilSiapDuaFaktor>,
}

/// Penerbit di aplikasi authenticator: nama aplikasi dari konfigurasi.
fn penerbit_dua_faktor() -> String {
    let konfigurasi = laravel::config();
    let nama = konfigurasi.app.name.trim();
    if nama.is_empty() {
        "LMS".to_owned()
    } else {
        nama.to_owned()
    }
}

fn url_dua_faktor(rahasia: &str, akun: &str) -> String {
    domain::totp::url_otpauth(rahasia, akun, &penerbit_dua_faktor())
}

async fn baris_dua_faktor(user_id: u64) -> Hasil<Option<TwoFactorAuthentication>> {
    TwoFactorAuthentication::first_where(TwoFactorAuthentication::user_id.eq(user_id)).await
}

/// Apakah 2FA pengguna sudah aktif (dikonfirmasi kode TOTP)?
pub async fn dua_faktor_aktif(user_id: u64) -> Hasil<bool> {
    Ok(baris_dua_faktor(user_id)
        .await?
        .is_some_and(|baris| baris.confirmed_at.is_some()))
}

/// Status 2FA untuk halaman profil, termasuk rahasia pengaturan tertunda agar
/// halaman bisa menampilkan ulang secret/URI setelah muat ulang.
pub async fn status_dua_faktor(user_id: u64) -> Hasil<StatusDuaFaktor> {
    let Some(baris) = baris_dua_faktor(user_id).await? else {
        return Ok(StatusDuaFaktor {
            aktif: false,
            menunggu: None,
        });
    };
    if baris.confirmed_at.is_some() {
        return Ok(StatusDuaFaktor {
            aktif: true,
            menunggu: None,
        });
    }
    let secret = baris.secret.to_string();
    let user = User::find(user_id)
        .await?
        .ok_or_else(|| galat(JenisGalat::TidakAda, "User tidak ditemukan"))?;
    Ok(StatusDuaFaktor {
        aktif: false,
        menunggu: Some(HasilSiapDuaFaktor {
            otpauth_url: url_dua_faktor(&secret, &user.email),
            secret,
        }),
    })
}

/// Mulai pengaturan 2FA: rahasia TOTP acak disimpan terenkripsi, belum aktif
/// sampai kode pertama diverifikasi. Pengaturan tertunda yang ada dipakai ulang.
pub async fn siapkan_dua_faktor(user_id: u64) -> Hasil<HasilSiapDuaFaktor> {
    let user = User::find(user_id)
        .await?
        .ok_or_else(|| galat(JenisGalat::TidakAda, "User tidak ditemukan"))?;
    if let Some(baris) = baris_dua_faktor(user_id).await? {
        if baris.confirmed_at.is_some() {
            return Err(konflik("Autentikasi dua faktor sudah aktif"));
        }
        let secret = baris.secret.to_string();
        return Ok(HasilSiapDuaFaktor {
            otpauth_url: url_dua_faktor(&secret, &user.email),
            secret,
        });
    }
    // 32 karakter acak (≈190 bit) sebagai bita kunci; authenticator menerima base32-nya.
    let secret = domain::totp::base32_encode(laravel::str::random(32).as_bytes());
    create!(TwoFactorAuthentication {
        user_id,
        secret: secret.clone(),
        recovery_codes: Json(Vec::new()),
        confirmed_at: None::<Timestamp>,
    })
    .await?;
    Ok(HasilSiapDuaFaktor {
        otpauth_url: url_dua_faktor(&secret, &user.email),
        secret,
    })
}

/// Satu kode pemulihan berformat `ABCDE-FGHIJ` (huruf besar/angka).
fn kode_pemulihan_satu() -> String {
    loop {
        let mentah: String = laravel::str::random(32)
            .chars()
            .filter(|huruf| huruf.is_ascii_uppercase() || huruf.is_ascii_digit())
            .take(domain::dua_faktor::PANJANG_KODE_PEMULIHAN)
            .collect();
        if mentah.len() == domain::dua_faktor::PANJANG_KODE_PEMULIHAN {
            return domain::dua_faktor::format_kode_pemulihan(&mentah);
        }
    }
}

/// Buat kode pemulihan baru: teks asli (ditampilkan sekali) dan hash sandinya (disimpan).
async fn kode_pemulihan_baru() -> Hasil<(Vec<String>, Vec<String>)> {
    let mut asli = Vec::with_capacity(domain::dua_faktor::JUMLAH_KODE_PEMULIHAN);
    let mut hash = Vec::with_capacity(domain::dua_faktor::JUMLAH_KODE_PEMULIHAN);
    for _ in 0..domain::dua_faktor::JUMLAH_KODE_PEMULIHAN {
        let kode = kode_pemulihan_satu();
        hash.push(make(&kode).await?.into_string());
        asli.push(kode);
    }
    Ok((asli, hash))
}

/// Verifikasi TOTP atau kode pemulihan; kode pemulihan yang cocok langsung
/// dihapus dari daftar hash (sekali pakai).
async fn periksa_kode_dua_faktor(baris: &mut TwoFactorAuthentication, kode: &str) -> Hasil<()> {
    let kode = kode.trim();
    if domain::totp::verifikasi_base32(&baris.secret, kode, sekarang().as_second()) {
        return Ok(());
    }
    if !domain::dua_faktor::tampak_kode_pemulihan(kode) {
        return Err(tidak_valid("Kode 2FA salah atau sudah kedaluwarsa"));
    }
    let kode = domain::dua_faktor::normalisasi_kode_pemulihan(kode);
    for (posisi, hash) in baris.recovery_codes.iter().enumerate() {
        if check(&kode, &PasswordHash::from(hash.clone())).await {
            let mut sisa = baris.recovery_codes.to_vec();
            sisa.remove(posisi);
            update!(baris {
                recovery_codes: Json(sisa)
            })
            .await?;
            return Ok(());
        }
    }
    Err(tidak_valid("Kode 2FA salah atau sudah kedaluwarsa"))
}

/// Aktifkan 2FA: verifikasi kode TOTP pertama, set `confirmed_at`, dan buat 8
/// kode pemulihan (teks asli dikembalikan sekali, hash-nya disimpan).
pub async fn aktifkan_dua_faktor(user_id: u64, kode: &str) -> Hasil<Vec<String>> {
    let mut baris = baris_dua_faktor(user_id)
        .await?
        .ok_or_else(|| tidak_valid("Mulai pengaturan 2FA terlebih dahulu"))?;
    if baris.confirmed_at.is_some() {
        return Err(konflik("Autentikasi dua faktor sudah aktif"));
    }
    if !domain::totp::verifikasi_base32(&baris.secret, kode, sekarang().as_second()) {
        return Err(tidak_valid("Kode 2FA salah atau sudah kedaluwarsa"));
    }
    let (asli, hash) = kode_pemulihan_baru().await?;
    update!(baris {
        confirmed_at: sekarang(),
        recovery_codes: Json(hash)
    })
    .await?;
    Ok(asli)
}

/// Verifikasi kode saat login (TOTP atau kode pemulihan sekali pakai).
pub async fn verifikasi_dua_faktor(user_id: u64, kode: &str) -> Hasil<()> {
    let mut baris = baris_dua_faktor(user_id)
        .await?
        .filter(|baris| baris.confirmed_at.is_some())
        .ok_or_else(|| tidak_valid("Autentikasi dua faktor tidak aktif"))?;
    periksa_kode_dua_faktor(&mut baris, kode).await
}

/// Nonaktifkan 2FA: wajib sandi akun (bila diatur sendiri) dan kode 2FA yang sah.
pub async fn nonaktifkan_dua_faktor(user: &User, sandi: Option<&Password>, kode: &str) -> Hasil<()> {
    if user.password_set {
        let cocok = match sandi {
            Some(sandi) => check(sandi.as_str(), &user.password).await,
            None => false,
        };
        if !cocok {
            return Err(dengan_status(401, "Password saat ini salah"));
        }
    }
    let mut baris = baris_dua_faktor(user.id)
        .await?
        .filter(|baris| baris.confirmed_at.is_some())
        .ok_or_else(|| tidak_valid("Autentikasi dua faktor tidak aktif"))?;
    periksa_kode_dua_faktor(&mut baris, kode).await?;
    TwoFactorAuthentication::query()
        .filter(TwoFactorAuthentication::id.eq(baris.id))
        .delete()
        .await?;
    Ok(())
}

/// Buat ulang kode pemulihan (kode lama tidak berlaku), setelah membuktikan kode 2FA.
pub async fn regenerasi_kode_pemulihan(user_id: u64, kode: &str) -> Hasil<Vec<String>> {
    let mut baris = baris_dua_faktor(user_id)
        .await?
        .filter(|baris| baris.confirmed_at.is_some())
        .ok_or_else(|| tidak_valid("Autentikasi dua faktor tidak aktif"))?;
    periksa_kode_dua_faktor(&mut baris, kode).await?;
    let (asli, hash) = kode_pemulihan_baru().await?;
    update!(baris {
        recovery_codes: Json(hash)
    })
    .await?;
    Ok(asli)
}

// ---------------------------------------------------------------------------
// Admin pengguna
// ---------------------------------------------------------------------------

/// Satu halaman daftar pengguna untuk admin.
#[derive(Clone, Debug, Serialize)]
pub struct DaftarPengguna {
    pub items: Vec<PenggunaAman>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
}

/// Daftar pengguna (paritas `list` lama): filter peran & pencarian nama/email,
/// urutan terbaru dulu, paginasi ternormalisasi domain.
pub async fn daftar_pengguna(
    role: Option<Role>,
    kata: Option<&str>,
    page: Option<i64>,
    limit: Option<i64>,
) -> Hasil<DaftarPengguna> {
    let kata = kata.map(str::trim).filter(|isi| !isi.is_empty());
    if let Some(kata) = kata
        && !domain::akun::pencarian_valid(kata)
    {
        return Err(tidak_valid("Kata pencarian maksimal 80 karakter"));
    }
    let (halaman, batas) = domain::akun::normalisasi_pagiasi(page, limit);

    macro_rules! kueri {
        () => {{
            let mut q = User::query();
            if let Some(role) = role {
                q = q.filter(User::role.eq(role));
            }
            if let Some(kata) = kata {
                q = q.filter(User::name.contains(kata) | User::email.contains(kata));
            }
            q
        }};
    }

    let total = kueri!().count().await?;
    let terlewati = u64::try_from((halaman - 1) * batas).unwrap_or(0);
    let items = kueri!()
        .order_by(User::created_at.desc())
        .order_by(User::id.desc())
        .offset(terlewati)
        .limit(u64::try_from(batas).unwrap_or(20))
        .get()
        .await?;

    Ok(DaftarPengguna {
        items: items.iter().map(aman).collect(),
        total: i64::try_from(total).unwrap_or(i64::MAX),
        page: halaman,
        limit: batas,
    })
}

/// Nama pengguna per id (satu kueri batch) untuk modul lain yang menampilkan
/// pemilik data, misalnya nama mentor di kartu kursus.
pub async fn nama_pengguna(ids: &[u64]) -> Hasil<HashMap<u64, String>> {
    if ids.is_empty() {
        return Ok(HashMap::new());
    }
    let mut unik = ids.to_vec();
    unik.sort_unstable();
    unik.dedup();
    let rows = User::query().filter(User::id.is_in(unik)).get().await?;
    Ok(rows.into_iter().map(|u| (u.id, u.name)).collect())
}

/// Ekspor CSV pengguna (paritas `exportCsv` lama): maks 5000 baris.
pub async fn ekspor_pengguna_csv(role: Option<Role>, kata: Option<&str>) -> Hasil<String> {
    let kata = kata.map(str::trim).filter(|isi| !isi.is_empty());
    if let Some(kata) = kata
        && !domain::akun::pencarian_valid(kata)
    {
        return Err(tidak_valid("Kata pencarian maksimal 80 karakter"));
    }

    let mut q = User::query();
    if let Some(role) = role {
        q = q.filter(User::role.eq(role));
    }
    if let Some(kata) = kata {
        q = q.filter(User::name.contains(kata) | User::email.contains(kata));
    }
    let pengguna = q
        .order_by(User::created_at.desc())
        .order_by(User::id.desc())
        .limit(5000)
        .get()
        .await?;

    let cap: Vec<String> = pengguna.iter().map(|user| user.created_at.to_string()).collect();
    let baris: Vec<domain::akun::BarisEkspor<'_>> = pengguna
        .iter()
        .zip(&cap)
        .map(|(user, cap)| domain::akun::BarisEkspor {
            id: user.id,
            name: &user.name,
            email: &user.email,
            role: user.role.sebagai_str(),
            is_active: user.is_active,
            created_at: cap,
        })
        .collect();
    Ok(domain::akun::buat_csv(&baris))
}

/// Admin membuat akun (paritas `adminCreateUser` lama): peran yang boleh dibuat
/// ditentukan `domain::akun::peran_boleh_dibuat_admin`.
/// Pencatatan audit lama adalah milik modul pengaturan — integrasi koordinator (event).
pub async fn buat_pengguna_admin(name: &str, email: &str, password: &Password, role: Role) -> Hasil<PenggunaAman> {
    if !domain::akun::peran_boleh_dibuat_admin(role.sebagai_str()) {
        return Err(tidak_valid("Peran tidak valid untuk dibuat admin"));
    }
    let email = domain::akun::normalisasi_email(email);
    let name = validasi_nama(name)?;
    validasi_sandi(password.as_str())?;
    if ada_email(&email).await? {
        return Err(konflik("Email sudah terdaftar"));
    }
    let hash = make(password.as_str()).await?;
    let user = create!(User {
        name: &name,
        email: &email,
        password: hash,
        password_set: true,
        role,
    })
    .await?;
    Ok(aman(&user))
}

/// Admin mengubah peran/status akun (paritas `updateByAdmin` lama; tanpa hapus akun).
pub async fn ubah_pengguna_admin(target_id: u64, role: Option<Role>, is_active: Option<bool>) -> Hasil<PenggunaAman> {
    if role.is_none() && is_active.is_none() {
        return Err(tidak_valid("Minimal satu field diisi"));
    }
    let mut user = User::find(target_id)
        .await?
        .ok_or_else(|| galat(JenisGalat::TidakAda, "User tidak ditemukan"))?;
    let role_baru = role.unwrap_or(user.role);
    let aktif_baru = is_active.unwrap_or(user.is_active);
    update!(user {
        role: role_baru,
        is_active: aktif_baru
    })
    .await?;
    user.role = role_baru;
    user.is_active = aktif_baru;
    Ok(aman(&user))
}

// ---------------------------------------------------------------------------
// Token SSO
// ---------------------------------------------------------------------------

/// Token SSO yang baru diterbitkan (token asli hanya dikembalikan sekali di sini).
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HasilTokenSso {
    pub token: String,
    pub expires_at: Timestamp,
    pub app_id: String,
    pub redirect_url: String,
}

/// Terbitkan token SSO sekali pakai 60 detik (paritas `createSsoToken` lama).
pub async fn terbitkan_token_sso(user_id: u64, app_id: &str, user_agent: &str) -> Hasil<HasilTokenSso> {
    let app_id = if app_id.is_empty() {
        domain::sso::APLIKASI_BAWAAN
    } else {
        app_id
    };
    let token = token_acak(48);
    let berakhir = domain::sso::berakhir_pada(sekarang());
    create!(SsoToken {
        token_hash: &hash_token(&token)?,
        user_id,
        app_id,
        expires_at: berakhir,
        user_agent,
    })
    .await?;

    let url_aplikasi = laravel::config()
        .section::<Identitas>()
        .sso_app_url
        .clone()
        .filter(|nilai| !nilai.trim().is_empty())
        .unwrap_or_else(|| "http://localhost:5174".to_owned());
    Ok(HasilTokenSso {
        redirect_url: domain::sso::url_pengembalian(&url_aplikasi, &token),
        token,
        expires_at: berakhir,
        app_id: app_id.to_owned(),
    })
}

/// Tukar token SSO (paritas `exchangeSsoToken` lama): klaim atomik dulu (terpakai
/// termasuk bila kedaluwarsa), baru umur dan status akun diperiksa. Mengembalikan
/// pengguna untuk dibuatkan sesi oleh handler, beserta app id token itu.
pub async fn tukar_token_sso(token: &str) -> Hasil<(User, String)> {
    let kini = sekarang();
    let token_hash = hash_token(token)?;
    let tidak_valid_token = || dengan_status(401, "Token SSO tidak valid atau sudah dipakai");

    let baris = SsoToken::first_where(SsoToken::token_hash.eq(&token_hash))
        .await?
        .ok_or_else(tidak_valid_token)?;
    let keadaan = domain::sso::nilai(baris.expires_at, baris.used_at, kini);

    let kena = SsoToken::query()
        .filter(SsoToken::token_hash.eq(&token_hash) & SsoToken::used_at.is_null())
        .update()
        .used_at(kini)
        .await?;
    if kena == 0 {
        return Err(tidak_valid_token());
    }
    match keadaan {
        domain::sso::KeadaanToken::Aktif => {}
        domain::sso::KeadaanToken::Terpakai => return Err(tidak_valid_token()),
        domain::sso::KeadaanToken::Kedaluwarsa => {
            return Err(dengan_status(401, "Token SSO kadaluarsa, silakan masuk ulang dari LMS"));
        }
    }

    let user = User::find(baris.user_id)
        .await?
        .ok_or_else(|| dengan_status(401, "Sesi tidak valid"))?;
    if !user.is_active {
        return Err(galat(JenisGalat::TidakBerizin, "Akun dinonaktifkan"));
    }
    Ok((user, baris.app_id))
}

// ---------------------------------------------------------------------------
// Token API bearer (api_tokens): login kredensial klien eksternal, bearer per
// request lewat guard::ApiTokens. Tanpa umur bawaan; dicabut dengan menghapus
// baris. Daftar token tidak diekspos ke klien mana pun.
// ---------------------------------------------------------------------------

/// Hash token API untuk disimpan/dicari: HMAC-SHA256 label `api-token` atas
/// kunci aplikasi (pola `token_acak` + hash yang sama dengan token SSO).
/// Dipakai bersama oleh penerbitan, pencabutan, dan guard.
pub(crate) fn hash_token_api(teks: &str) -> Hasil<String> {
    Ok(domain::sandi::hmac_sha256_hex(&kunci()?, &["api-token", teks]))
}

/// Terbitkan token API untuk pengguna; hanya hashnya disimpan dan token asli
/// dikembalikan sekali di sini. Umur kosong (hidup sampai dicabut/diisi manual).
pub async fn terbitkan_token(user: &User, name: Option<&str>) -> Hasil<String> {
    let token = token_acak(domain::token_api::PANJANG_TOKEN);
    let nama = domain::token_api::nama_token(name);
    create!(ApiToken {
        user_id: user.id,
        name: &nama,
        token_hash: &hash_token_api(&token)?,
        last_used_at: None::<Timestamp>,
        expires_at: None::<Timestamp>,
    })
    .await?;
    Ok(token)
}

/// Cabut token yang hashnya disajikan: hapus barisnya. Idempoten — token yang
/// sudah tak ada perlakukan sama (tak ada yang perlu dicabut).
pub async fn cabut_token(token_hash: &str) -> Hasil<()> {
    ApiToken::query()
        .filter(ApiToken::token_hash.eq(token_hash))
        .delete()
        .await?;
    Ok(())
}
