//! Handler halaman web (Inertia) identitas: login/register OTP/verifikasi,
//! pemulihan sandi, profil, dan admin pengguna untuk grup `web`.
//!
//! Handler tipis di atas actions existing; pola form mengikuti docs inertia:
//! POST/PATCH sukses → redirect + flash sesi `success`, gagal field →
//! `invalid!` (redirect back + error sesi), gagal lain → back + flash `error`.
//! Rute didaftarkan integrator lewat [`routes_halaman`] (belum terdaftar di sini).

use laravel::auth::{Auth, Authenticate};
use laravel::http::middleware::Throttle;
use laravel::inertia::{self, Inertia, Page, props};
use laravel::prelude::*;
use laravel::routing::Router;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use super::super::actions::{self, HasilAkhir, UbahProfil};
use super::super::domain;
use super::super::models::{Role, User};
use super::autentikasi::{
    AturUlangSandi, DuaFaktor, GantiSandi, KodeDuaFaktor, LupaSandi, Masuk, NonaktifkanDuaFaktor,
};
use super::dua_faktor;
use super::pendaftaran::{Daftar, KirimUlang, VerifikasiEmail};
use super::pengguna::{BuatPengguna, DaftarPenggunaQuery, UbahPengguna, UbahSaya};
use crate::events::{AksiPenggunaAdmin, PenggunaDikelolaAdmin};
use crate::http::middleware::{PeranMinimum, require_role};

/// Kunci sesi intended framework (`laravel-rust-http` auth::INTENDED, 0.3.0).
/// `Redirect::intended` hanya bisa memakai fallback handler terdaftar; halaman
/// tujuan per peran di sini berupa path lintas modul (`/belajar`, `/mentor`),
/// jadi intended dibaca manual lalu hanya path-nya yang dipakai (aman origin).
const KUNCI_INTENDED: &str = "url.intended";

/// Ambil path dari URL intended (absolut same-origin atau path), tolak sisanya.
fn jalur_aman(url: &str) -> Option<String> {
    let path = if let Some(pos) = url.find("://") {
        let rest = &url[pos + 3..];
        rest.find('/').map(|i| &rest[i..])?
    } else {
        url
    };
    if path.starts_with('/') && !path.starts_with("//") {
        Some(path.to_owned())
    } else {
        None
    }
}

/// Tujuan sesudah masuk: halaman intended bila ada & aman, selain itu per peran
/// (paritas `dashboardFor` lama: student `/belajar`, mentor `/mentor`, admin `/admin`;
/// pembuat kursus ikut panel mentor, penulis ke panel artikel).
fn tujuan_masuk(request: &Request, user: &User) -> Redirect {
    if let Ok(session) = request.session()
        && let Some(url) = session.pull::<String>(KUNCI_INTENDED)
        && let Some(path) = jalur_aman(&url)
    {
        return Redirect::to(path);
    }
    Redirect::to(match user.role {
        Role::Student => "/belajar",
        Role::Mentor | Role::Creator => "/mentor",
        Role::Writer => "/admin/artikel",
        Role::Admin => "/admin",
    })
}

/// Hanya admin (pola `pastikan_admin` di handlers/pengguna.rs JSON).
fn pastikan_admin(user: &User) -> laravel::Result<()> {
    if user.role != Role::Admin {
        return Err(laravel::abort_with(403, "Hanya admin yang dapat melakukan aksi ini"));
    }
    Ok(())
}

fn peran_dari(kata: &str) -> laravel::Result<Role> {
    Role::dari_str(kata).ok_or_else(|| laravel::abort_with(422, "Peran tidak dikenal"))
}

/// Peran query opsional: string kosong dari form filter dianggap tidak diisi.
fn peran_query(kata: Option<&str>) -> laravel::Result<Option<Role>> {
    kata.filter(|isi| !isi.trim().is_empty()).map(peran_dari).transpose()
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

/// GET /login — halaman masuk (layout AuthLayout diatur per halaman di React).
#[laravel::auth::page(login)]
pub async fn tampil_login() -> Page {
    inertia::render("Auth/Login", props! {})
}

/// POST /login — periksa kredensial lewat guard; akun nonaktif ditolak sesudah
/// sandi benar (urutan lama). Sukses: intended aman atau landing per peran.
pub async fn masuk_web(auth: Auth<User>, form: ValidRequest<Masuk>) -> laravel::Result<Redirect> {
    let (form, request) = form.into_parts();
    let Some(user) = auth.validate(&form.email, &form.password).await? else {
        invalid!(email => "Email atau password salah");
    };
    match domain::akun::keputusan_masuk(true, user.is_active) {
        domain::akun::KeputusanMasuk::Boleh => {}
        domain::akun::KeputusanMasuk::AkunNonaktif => {
            invalid!(email => "Akun dinonaktifkan");
        }
        domain::akun::KeputusanMasuk::KredensialSalah => {
            invalid!(email => "Email atau password salah");
        }
    }
    if actions::dua_faktor_aktif(user.id).await? {
        dua_faktor::mulai(request.session()?, user.id, form.remember);
        return Ok(Redirect::to("/login/2fa"));
    }
    auth.login(&user).remember(form.remember).await?;
    Ok(tujuan_masuk(&request, &user).with("success", "Berhasil masuk. Selamat datang kembali!"))
}

/// GET /login/2fa — halaman kode 2FA; tanpa tantangan pending kembali ke login.
pub async fn tampil_login_dua_faktor(session: Session) -> laravel::Result<Response> {
    if dua_faktor::ambil(&session).is_none() {
        return Ok(Redirect::to("/login")
            .with("error", "Sesi verifikasi 2FA kedaluwarsa. Silakan masuk lagi.")
            .into_response());
    }
    Ok(inertia::render("Auth/DuaFaktor", props! {}).into_response())
}

/// POST /login/2fa — verifikasi kode TOTP/kode pemulihan lalu buat sesi.
pub async fn masuk_dua_faktor_web(
    auth: Auth<User>,
    session: Session,
    form: ValidRequest<DuaFaktor>,
) -> laravel::Result<Redirect> {
    let (form, request) = form.into_parts();
    let Some(tantangan) = dua_faktor::ambil(&session) else {
        return Ok(Redirect::to("/login").with("error", "Sesi verifikasi 2FA kedaluwarsa. Silakan masuk lagi."));
    };
    if let Err(galat) = actions::verifikasi_dua_faktor(tantangan.user_id, &form.code).await {
        if dua_faktor::catat_gagal(&session) {
            invalid!(code => galat.to_string());
        }
        return Ok(Redirect::to("/login").with("error", "Terlalu banyak percobaan. Silakan masuk lagi."));
    }
    let user = User::find(tantangan.user_id)
        .await?
        .filter(|user| user.is_active)
        .ok_or_else(|| laravel::abort_with(401, "Sesi verifikasi 2FA tidak valid. Silakan masuk lagi."))?;
    auth.login(&user).remember(tantangan.ingat).await?;
    dua_faktor::bersihkan(&session);
    Ok(tujuan_masuk(&request, &user).with("success", "Berhasil masuk. Selamat datang kembali!"))
}

// ---------------------------------------------------------------------------
// Register dua langkah (OTP) + verifikasi challenge
// ---------------------------------------------------------------------------

/// GET /register — formulir nama/email/password.
pub async fn tampil_register() -> Page {
    inertia::render("Auth/Register", props! {})
}

/// POST /register — langkah 1: daftar tanpa OTP membuat challenge & mengirim
/// kode 6 digit ke email (actions::daftar cabang challenge, paritas UI lama),
/// lalu ke halaman kode. Nama/sandi tertunda aman di tabel challenge, bukan sesi.
pub async fn daftar_web(auth: Auth<User>, form: ValidRequest<Daftar>) -> laravel::Result<Redirect> {
    let (form, request) = form.into_parts();
    match actions::daftar(&form.name, &form.email, &form.password, None).await {
        Ok(HasilAkhir::PerluVerifikasi(hasil)) => Ok(Redirect::to("/register/kode")
            .with_query([
                ("challenge_id", hasil.challenge_id.as_str()),
                ("email", hasil.email.as_str()),
                ("expires_at", hasil.expires_at.to_string().as_str()),
                ("resend_available_at", hasil.resend_available_at.to_string().as_str()),
            ])
            .with(
                "success",
                "Kode OTP telah dikirim ke email Anda. Masukkan kode untuk menyelesaikan pendaftaran.",
            )),
        Ok(HasilAkhir::Pengguna(user)) => {
            auth.login(&user).await?;
            Ok(tujuan_masuk(&request, &user).with("success", "Pendaftaran berhasil. Selamat datang!"))
        }
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

/// Query halaman kode register/verifikasi (token challenge dari redirect/tautan).
#[laravel::query]
pub struct KodeQuery {
    pub token: Option<String>,
    pub challenge_id: Option<String>,
    pub email: Option<String>,
    pub expires_at: Option<String>,
    pub resend_available_at: Option<String>,
}

/// GET /register/kode — langkah 2: masukkan kode OTP pendaftaran.
pub async fn tampil_register_kode(Query(query): Query<KodeQuery>) -> Page {
    let token = query.token.or(query.challenge_id);
    inertia::render(
        "Auth/RegisterKode",
        props! {
            token => token,
            email => query.email,
            expires_at => query.expires_at,
            resend_available_at => query.resend_available_at,
        },
    )
}

/// GET /verifikasi — verifikasi email challenge generik (token lewat query).
pub async fn tampil_verifikasi(Query(query): Query<KodeQuery>) -> Page {
    let token = query.token.or(query.challenge_id);
    inertia::render(
        "Auth/Verifikasi",
        props! {
            token => token,
            email => query.email,
            expires_at => query.expires_at,
            resend_available_at => query.resend_available_at,
        },
    )
}

/// Verifikasi kode challenge lalu masuk sesi bersama (register & verifikasi).
async fn verifikasi_lalu_masuk(
    auth: &Auth<User>,
    request: &Request,
    challenge_id: &str,
    code: &str,
) -> laravel::Result<Redirect> {
    let user = match actions::verifikasi_email(challenge_id, code).await {
        Ok(user) => user,
        Err(e) => invalid!(code => e.to_string()),
    };
    auth.login(&user).await?;
    Ok(tujuan_masuk(request, &user).with("success", "Email Anda telah terverifikasi. Selamat datang!"))
}

/// POST /register/kode — verifikasi OTP pendaftaran; akun jadi lalu masuk sesi.
pub async fn verifikasi_register(auth: Auth<User>, form: ValidRequest<VerifikasiEmail>) -> laravel::Result<Redirect> {
    let (form, request) = form.into_parts();
    verifikasi_lalu_masuk(&auth, &request, &form.challenge_id, &form.code).await
}

/// POST /verifikasi — verifikasi challenge email (kode + token/challenge_id).
pub async fn verifikasi_tantangan(auth: Auth<User>, form: ValidRequest<VerifikasiEmail>) -> laravel::Result<Redirect> {
    let (form, request) = form.into_parts();
    verifikasi_lalu_masuk(&auth, &request, &form.challenge_id, &form.code).await
}

/// POST /verifikasi/kirim-ulang — kirim ulang kode challenge (jeda 60 dtk di domain).
pub async fn kirim_ulang_web(Valid(form): Valid<KirimUlang>) -> laravel::Result<Redirect> {
    match actions::kirim_ulang_kode(&form.challenge_id).await {
        Ok(_) => Ok(Redirect::back().with("success", "Kode baru telah dikirim. Gunakan kode dari email terbaru.")),
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

// ---------------------------------------------------------------------------
// Lupa & atur ulang sandi
// ---------------------------------------------------------------------------

/// Query halaman lupa/atur ulang (email & challenge dari langkah sebelumnya).
#[laravel::query]
pub struct PulihQuery {
    pub email: Option<String>,
    pub challenge_id: Option<String>,
}

/// GET /lupa-sandi — minta kode pemulihan via email.
pub async fn tampil_lupa(Query(query): Query<PulihQuery>) -> Page {
    inertia::render("Auth/LupaSandi", props! { email => query.email })
}

/// POST /lupa-sandi — kirim kode pemulihan; jawaban generik anti-enumerasi,
/// lalu ke halaman atur ulang membawa email + challenge_id.
pub async fn kirim_kode_pulih(Valid(form): Valid<LupaSandi>) -> laravel::Result<Redirect> {
    match actions::minta_pemulihan(&form.email).await {
        Ok(hasil) => Ok(Redirect::to("/atur-ulang-sandi")
            .with_query([
                ("email", form.email.as_str()),
                ("challenge_id", hasil.challenge_id.as_str()),
            ])
            .with("success", hasil.message)),
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

/// GET /atur-ulang-sandi — form kode + sandi baru.
pub async fn tampil_atur(Query(query): Query<PulihQuery>) -> Page {
    inertia::render(
        "Auth/AturUlangSandi",
        props! { email => query.email, challenge_id => query.challenge_id },
    )
}

/// POST /atur-ulang-sandi — klaim kode pemulihan & simpan sandi baru.
pub async fn atur_sandi_web(Valid(form): Valid<AturUlangSandi>) -> laravel::Result<Redirect> {
    match actions::atur_ulang_sandi(&form.email, &form.challenge_id, &form.code, &form.new_password).await {
        Ok(()) => Ok(Redirect::to("/login").with("success", "Kata sandi berhasil diperbarui. Silakan masuk kembali.")),
        Err(e) => invalid!(code => e.to_string()),
    }
}

// ---------------------------------------------------------------------------
// Google & keluar
// ---------------------------------------------------------------------------

/// GET /google — redirect ke endpoint JSON existing `GET /auth/google` (web)
/// yang menerbitkan client id + nonce Google.
pub async fn google_web() -> Redirect {
    Redirect::to("/auth/google")
}

/// GET /callback — halaman penukar token SSO (`?token=...`, target redirect
/// `domain::sso::url_pengembalian`). Komponen membaca token dari URL lalu
/// POST ke kontrak existing `POST /auth/sso/exchange`; halaman ini sendiri
/// tidak menukar token (token sekali pakai, jangan ter-render sebagai prop).
pub async fn tampil_sso_callback() -> Page {
    inertia::render("Auth/SsoCallback", props! {})
}

/// POST /logout (wajib sesi) — keluar lalu ke halaman masuk.
pub async fn keluar_web(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();
    Ok(Redirect::to("/login"))
}

// ---------------------------------------------------------------------------
// Profil sendiri
// ---------------------------------------------------------------------------

/// GET /profil (wajib sesi) — DTO aman profil sendiri, status 2FA, dan kode
/// pemulihan yang baru dibuat (hanya sekali, dari flash sesi).
pub async fn tampil_profil(Authenticated(user): Authenticated<User>, session: Session) -> laravel::Result<Page> {
    let dua_faktor = actions::status_dua_faktor(user.id).await?;
    let kode_pemulihan = session.pull::<Vec<String>>("kode_pemulihan");
    Ok(inertia::render(
        "Profil/ProfilSaya",
        props! {
            profil => actions::aman(&user),
            dua_faktor => dua_faktor,
            kode_pemulihan => kode_pemulihan,
        },
    ))
}

/// POST /profil/2fa/siapkan — buat rahasia TOTP tertunda untuk dimasukkan manual.
pub async fn siapkan_dua_faktor_web(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    match actions::siapkan_dua_faktor(user.id).await {
        Ok(_) => Ok(Redirect::back().with(
            "success",
            "Masukkan secret di aplikasi authenticator, lalu konfirmasi dengan kodenya.",
        )),
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

/// POST /profil/2fa/aktifkan — verifikasi kode TOTP pertama; kode pemulihan
/// ditampilkan sekali lewat flash.
pub async fn aktifkan_dua_faktor_web(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<KodeDuaFaktor>,
) -> laravel::Result<Redirect> {
    match actions::aktifkan_dua_faktor(user.id, &form.code).await {
        Ok(kode_pemulihan) => Ok(Redirect::back()
            .with("success", "2FA aktif. Simpan kode pemulihan Anda di tempat aman.")
            .with("kode_pemulihan", kode_pemulihan)),
        Err(e) => invalid!(code => e.to_string()),
    }
}

/// POST /profil/2fa/nonaktifkan — wajib sandi (bila akun punya sandi sendiri) + kode.
pub async fn nonaktifkan_dua_faktor_web(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<NonaktifkanDuaFaktor>,
) -> laravel::Result<Redirect> {
    match actions::nonaktifkan_dua_faktor(&user, form.password.as_ref(), &form.code).await {
        Ok(()) => Ok(Redirect::back().with("success", "2FA dinonaktifkan.")),
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

/// POST /profil/2fa/kode-pemulihan — buat ulang 8 kode pemulihan setelah kode 2FA sah.
pub async fn regenerasi_kode_pemulihan_web(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<KodeDuaFaktor>,
) -> laravel::Result<Redirect> {
    match actions::regenerasi_kode_pemulihan(user.id, &form.code).await {
        Ok(kode_pemulihan) => Ok(Redirect::back()
            .with("success", "Kode pemulihan baru dibuat. Kode lama tidak berlaku lagi.")
            .with("kode_pemulihan", kode_pemulihan)),
        Err(e) => invalid!(code => e.to_string()),
    }
}

/// PATCH /profil — ubah nama/bio/avatar_url (avatar dari alur presign media).
pub async fn ubah_profil_web(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<UbahSaya>,
) -> laravel::Result<Redirect> {
    let ubah = UbahProfil {
        name: form.name.present().cloned(),
        bio: form.bio.present().cloned(),
        avatar_url: form.avatar_url.present().cloned(),
    };
    match actions::ubah_profil(user.id, ubah).await {
        Ok(_) => Ok(Redirect::back().with("success", "Profil tersimpan.")),
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

/// POST /profil/ganti-sandi — sandi lama dicek bila akun bersandi sendiri;
/// akun Google murni boleh langsung mengatur (domain::akun::boleh_ganti_sandi).
pub async fn ganti_sandi_web(auth: Auth<User>, Valid(form): Valid<GantiSandi>) -> laravel::Result<Redirect> {
    let Some(user) = auth.user().await? else {
        return Err(laravel::abort_with(401, "Sesi tidak valid"));
    };
    if let Err(e) = actions::periksa_ganti_sandi(&user, form.current_password.as_ref()).await {
        invalid!(current_password => e.to_string());
    }
    auth.update_password(&form.new_password).await?;
    actions::tandai_sandi_diatur(user.id).await?;
    Ok(Redirect::back().with("success", "Password berhasil diganti."))
}

// ---------------------------------------------------------------------------
// Admin pengguna
// ---------------------------------------------------------------------------

/// GET /admin/pengguna (admin) — daftar + pencarian + filter peran + paginasi.
pub async fn tampil_pengguna(
    Authenticated(user): Authenticated<User>,
    Query(kata): Query<DaftarPenggunaQuery>,
) -> laravel::Result<Page> {
    pastikan_admin(&user)?;
    let role = peran_query(kata.role.as_deref())?;
    let hasil = actions::daftar_pengguna(role, kata.q.as_deref(), kata.page, kata.limit).await?;
    Ok(inertia::render(
        "Admin/Pengguna",
        props! {
            pengguna => hasil,
            filters => json!({ "role": kata.role, "q": kata.q }),
        },
    ))
}

/// GET /admin/pengguna/export (admin) — CSV dari actions existing (maks 5000).
pub async fn ekspor_pengguna_web(
    Authenticated(user): Authenticated<User>,
    Query(kata): Query<DaftarPenggunaQuery>,
) -> laravel::Result<Response> {
    pastikan_admin(&user)?;
    let role = peran_query(kata.role.as_deref())?;
    let csv = actions::ekspor_pengguna_csv(role, kata.q.as_deref()).await?;
    Ok(Response::new(format!("\u{feff}{csv}"))
        .with_header("content-type", "text/csv; charset=utf-8")
        .with_header("content-disposition", "attachment; filename=\"users.csv\""))
}

/// POST /admin/pengguna (admin) — buat akun student/mentor/writer/creator.
pub async fn buat_pengguna_web(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<BuatPengguna>,
) -> laravel::Result<Redirect> {
    pastikan_admin(&user)?;
    let role = peran_dari(&form.role)?;
    match actions::buat_pengguna_admin(&form.name, &form.email, &form.password, role).await {
        Ok(hasil) => {
            PenggunaDikelolaAdmin {
                aktor_id: user.id,
                aktor_peran: user.role.sebagai_str().to_owned(),
                aksi: AksiPenggunaAdmin::Buat,
                target_id: hasil.id,
                meta: json!({ "role": hasil.role, "email": hasil.email }),
            }
            .dispatch()
            .await?;
            Ok(Redirect::to("/admin/pengguna").with("success", "Pengguna berhasil dibuat."))
        }
        Err(e) => invalid!(email => e.to_string()),
    }
}

/// PATCH /admin/pengguna/{id} (admin) — ubah peran/status aktif.
pub async fn ubah_pengguna_web(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<i64>,
    Valid(form): Valid<UbahPengguna>,
) -> laravel::Result<Redirect> {
    pastikan_admin(&aktor)?;
    let target_id = u64::try_from(id).map_err(|_| laravel::abort_with(404, "User tidak ditemukan"))?;
    let role = form.role.present().map(String::as_str).map(peran_dari).transpose()?;
    let mut meta = serde_json::Map::new();
    if let Some(role) = form.role.present() {
        meta.insert("role".to_owned(), json!(role));
    }
    if let Some(is_active) = form.is_active.present() {
        meta.insert("isActive".to_owned(), json!(is_active));
    }
    match actions::ubah_pengguna_admin(target_id, role, form.is_active.present().copied()).await {
        Ok(_) => {
            PenggunaDikelolaAdmin {
                aktor_id: aktor.id,
                aktor_peran: aktor.role.sebagai_str().to_owned(),
                aksi: AksiPenggunaAdmin::Ubah,
                target_id,
                meta: serde_json::Value::Object(meta),
            }
            .dispatch()
            .await?;
            Ok(Redirect::back().with("success", "Pengguna berhasil diperbarui."))
        }
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

// ---------------------------------------------------------------------------
// Rute halaman (didaftarkan integrator ke grup web; lihat CATATAN integrasi)
// ---------------------------------------------------------------------------

/// Rute halaman Inertia identitas untuk ditempel ke grup `web`.
pub fn routes_halaman(route: &mut Router) {
    route.get("/login", tampil_login);
    route
        .post("/login", masuk_web)
        .middleware(Throttle::per_minute(5).bucket("identitas-halaman-masuk"));
    route.get("/login/2fa", tampil_login_dua_faktor);
    route
        .post("/login/2fa", masuk_dua_faktor_web)
        .middleware(Throttle::per_minute(5).bucket("identitas-halaman-dua-faktor"));
    route.get("/register", tampil_register);
    route
        .post("/register", daftar_web)
        .middleware(Throttle::per_minute(5).bucket("identitas-halaman-daftar"));
    route.get("/register/kode", tampil_register_kode);
    route
        .post("/register/kode", verifikasi_register)
        .middleware(Throttle::per_minute(10).bucket("identitas-halaman-kode"));
    route.get("/verifikasi", tampil_verifikasi);
    route
        .post("/verifikasi", verifikasi_tantangan)
        .middleware(Throttle::per_minute(10).bucket("identitas-halaman-verifikasi"));
    route
        .post("/verifikasi/kirim-ulang", kirim_ulang_web)
        .middleware(Throttle::per_minute(5).bucket("identitas-halaman-kirim-ulang"));
    route.get("/lupa-sandi", tampil_lupa);
    route
        .post("/lupa-sandi", kirim_kode_pulih)
        .middleware(Throttle::per_minute(3).bucket("identitas-halaman-lupa-sandi"));
    route.get("/atur-ulang-sandi", tampil_atur);
    route
        .post("/atur-ulang-sandi", atur_sandi_web)
        .middleware(Throttle::per_minute(5).bucket("identitas-halaman-atur-ulang"));

    route.get("/google", google_web);
    route.get("/callback", tampil_sso_callback);

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", keluar_web);
        route.get("/profil", tampil_profil);
        route.patch("/profil", ubah_profil_web);
        route.post("/profil/ganti-sandi", ganti_sandi_web);
        route
            .post("/profil/2fa/siapkan", siapkan_dua_faktor_web)
            .middleware(Throttle::per_minute(10).bucket("identitas-2fa-profil"));
        route
            .post("/profil/2fa/aktifkan", aktifkan_dua_faktor_web)
            .middleware(Throttle::per_minute(10).bucket("identitas-2fa-profil"));
        route
            .post("/profil/2fa/nonaktifkan", nonaktifkan_dua_faktor_web)
            .middleware(Throttle::per_minute(10).bucket("identitas-2fa-profil"));
        route
            .post("/profil/2fa/kode-pemulihan", regenerasi_kode_pemulihan_web)
            .middleware(Throttle::per_minute(10).bucket("identitas-2fa-profil"));

        route.middleware(require_role(PeranMinimum::Admin)).group(|route| {
            route.get("/admin/pengguna", tampil_pengguna);
            route.get("/admin/pengguna/export", ekspor_pengguna_web);
            route.post("/admin/pengguna", buat_pengguna_web);
            route.patch("/admin/pengguna/{id}", ubah_pengguna_web);
        });
    });
}
