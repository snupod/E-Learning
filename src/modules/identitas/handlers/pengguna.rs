//! Handler pengguna: profil sendiri (`me`) dan pengelolaan pengguna oleh admin.
//! Tidak ada hapus pengguna (paritas lama — nonaktifkan lewat `is_active`).

use laravel::hash::Password;
use laravel::prelude::*;
use laravel::validation::Sometimes;

use super::super::actions::{self, UbahProfil};
use super::super::models::{Role, User, UserPolicy};
use crate::events::{AksiPenggunaAdmin, PenggunaDikelolaAdmin};

fn pastikan_admin(user: &User) -> laravel::Result<()> {
    if user.role != Role::Admin {
        return Err(laravel::abort_with(403, "Hanya admin yang dapat melakukan aksi ini"));
    }
    Ok(())
}

fn peran_dari(kata: &str) -> laravel::Result<Role> {
    Role::dari_str(kata).ok_or_else(|| laravel::abort_with(422, "Peran tidak dikenal"))
}

/// GET pengguna yang sedang masuk (paritas `GET auth/me` + `GET users/me` lama).
pub async fn saya(Authenticated(user): Authenticated<User>) -> Json<actions::PenggunaAman> {
    Json(actions::aman(&user))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahSaya {
    #[validate(max_length(80))]
    pub name: Sometimes<String>,
    #[validate(max_length(400))]
    pub bio: Sometimes<String>,
    #[validate(max_length(500))]
    pub avatar_url: Sometimes<String>,
}

/// PATCH profil sendiri: hanya field yang dikirim yang berubah.
pub async fn ubah_saya(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<UbahSaya>,
) -> laravel::Result<Json<actions::PenggunaAman>> {
    let ubah = UbahProfil {
        name: form.name.present().cloned(),
        bio: form.bio.present().cloned(),
        avatar_url: form.avatar_url.present().cloned(),
    };
    Ok(Json(actions::ubah_profil(user.id, ubah).await?))
}

#[laravel::query]
pub struct DaftarPenggunaQuery {
    pub role: Option<String>,
    pub q: Option<String>,
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

/// GET daftar pengguna (admin): peran, pencarian, paginasi.
pub async fn daftar_pengguna(
    Authenticated(user): Authenticated<User>,
    Query(kata): Query<DaftarPenggunaQuery>,
) -> laravel::Result<Json<actions::DaftarPengguna>> {
    pastikan_admin(&user)?;
    let role = kata.role.as_deref().map(peran_dari).transpose()?;
    let hasil = actions::daftar_pengguna(role, kata.q.as_deref(), kata.page, kata.limit).await?;
    Ok(Json(hasil))
}

/// GET ekspor CSV pengguna (admin).
pub async fn ekspor_pengguna(
    Authenticated(user): Authenticated<User>,
    Query(kata): Query<DaftarPenggunaQuery>,
) -> laravel::Result<Response> {
    pastikan_admin(&user)?;
    let role = kata.role.as_deref().map(peran_dari).transpose()?;
    let csv = actions::ekspor_pengguna_csv(role, kata.q.as_deref()).await?;
    Ok(Response::new(format!("\u{feff}{csv}"))
        .with_header("content-type", "text/csv; charset=utf-8")
        .with_header("content-disposition", "attachment; filename=\"users.csv\""))
}

fn peran_bawaan() -> String {
    "mentor".to_owned()
}

#[laravel::input]
#[validate(authenticated)]
pub struct BuatPengguna {
    #[validate(required, max_length(80))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(160), unique(User::email))]
    pub email: String,
    #[validate(required, password)]
    pub password: Password,
    #[serde(default = "peran_bawaan")]
    #[validate(one_of(["student", "mentor", "writer", "creator"]))]
    pub role: String,
}

/// POST buat akun oleh admin (peran student/mentor/writer/creator; bawaan mentor, paritas lama).
pub async fn buat_pengguna(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<BuatPengguna>,
) -> laravel::Result<Json<actions::PenggunaAman>> {
    pastikan_admin(&user)?;
    let role = peran_dari(&form.role)?;
    let hasil = actions::buat_pengguna_admin(&form.name, &form.email, &form.password, role).await?;
    PenggunaDikelolaAdmin {
        aktor_id: user.id,
        aktor_peran: user.role.sebagai_str().to_owned(),
        aksi: AksiPenggunaAdmin::Buat,
        target_id: hasil.id,
        meta: serde_json::json!({ "role": hasil.role, "email": hasil.email }),
    }
    .dispatch()
    .await?;
    Ok(Json(hasil))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahPengguna {
    #[validate(one_of(["student", "mentor", "writer", "creator", "admin"]))]
    pub role: Sometimes<String>,
    pub is_active: Sometimes<bool>,
}

/// PATCH peran/status pengguna oleh admin. Id tidak dikenal → 404; bukan admin → 403.
pub async fn ubah_pengguna(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<i64>,
    Valid(form): Valid<UbahPengguna>,
) -> laravel::Result<Json<actions::PenggunaAman>> {
    pastikan_admin(&aktor)?;

    let target_id = u64::try_from(id).map_err(|_| laravel::abort_with(404, "User tidak ditemukan"))?;
    // Kebijakan modul juga memeriksa target (admin yang mengelola).
    if let Some(target) = User::find(target_id).await?
        && !UserPolicy::manage(&aktor, &target)
    {
        return Err(laravel::abort_with(403, "Hanya admin yang dapat melakukan aksi ini"));
    }

    let peran_kata: Option<&str> = form.role.present().map(String::as_str);
    let role = peran_kata.map(peran_dari).transpose()?;
    let mut meta = serde_json::Map::new();
    if let Some(role) = form.role.present() {
        meta.insert("role".to_owned(), serde_json::json!(role));
    }
    if let Some(is_active) = form.is_active.present() {
        meta.insert("isActive".to_owned(), serde_json::json!(is_active));
    }
    let hasil = actions::ubah_pengguna_admin(target_id, role, form.is_active.present().copied()).await?;
    PenggunaDikelolaAdmin {
        aktor_id: aktor.id,
        aktor_peran: aktor.role.sebagai_str().to_owned(),
        aksi: AksiPenggunaAdmin::Ubah,
        target_id,
        meta: serde_json::Value::Object(meta),
    }
    .dispatch()
    .await?;
    Ok(Json(hasil))
}
