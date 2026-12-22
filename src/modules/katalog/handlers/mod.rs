//! Handler HTTP modul katalog: hanya menerjemahkan HTTP menjadi panggilan aksi.

pub mod articles;
pub mod categories;
pub mod coupons;
pub mod course_submissions;
pub mod courses;
pub mod halaman;
pub mod lecture_quizzes;
pub mod lectures;
pub mod sections;

use laravel::auth::Authorizable;

use super::actions::Pelaku;
use super::models::{Article, Coupon, Course};
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::models::{Role, User};

/// Umur tautan presign media di halaman katalog (detik), sama dengan
/// halaman belajar.
pub(crate) const TTL_TAUTAN_MEDIA: u64 = 3600;

/// Tautan unduh untuk key media: key kosong menjadi `None`; URL http(s) yang
/// sudah jadi diteruskan; key lain dipresign lewat kontrak penyimpan.
/// Kegagalan presign (key asing/tak terjangkau) tidak menggagalkan halaman,
/// cukup `None` — pola yang sama dengan halaman belajar.
pub(crate) async fn tautan_media(penyimpan: &dyn Penyimpan, key: &str) -> Option<String> {
    if key.is_empty() {
        return None;
    }
    if key.starts_with("http:") || key.starts_with("https:") {
        return Some(key.to_owned());
    }
    penyimpan
        .presign_download(key, TTL_TAUTAN_MEDIA)
        .await
        .ok()
        .map(|tautan| tautan.url)
}

/// Pelaku dari pengguna terotentikasi; peran dibaca dari model identitas
/// (satu-satunya penerjemah peran untuk modul ini).
pub(crate) fn pelaku(user: &User) -> Pelaku {
    Pelaku {
        user_id: user.id,
        admin: user.role == Role::Admin,
    }
}

/// Sama dengan `pelaku`: flag admin adalah peran asli pengguna, bukan
/// paksa-true. Rute admin dijaga guard peran `require_role` di routes.
pub(crate) fn pelaku_admin(user: &User) -> Pelaku {
    pelaku(user)
}

/// Lapis kedua kepemilikan kursus lewat policy model katalog, di samping
/// pemeriksaan yang tetap dilakukan `actions`. Admin dilewatkan: rute admin
/// sudah dijaga guard peran dan actions memang mengizinkan admin, sedangkan
/// `CoursePolicy` (tanpa `before`) hanya memeriksa pemilik. Baris yang tidak
/// ada dibiarkan ke actions agar galat 404 tetap seragam.
pub(crate) async fn pastikan_kepemilikan_kursus(
    user: &User,
    id: u64,
    cek: fn(&User, &Course) -> bool,
) -> laravel::Result<()> {
    let Some(kursus) = Course::find(id).await? else {
        return Ok(());
    };
    if user.can(cek, &kursus).await? || user.role == Role::Admin {
        return Ok(());
    }
    user.authorize(cek, &kursus).await
}

/// Padanan `pastikan_kepemilikan_kursus` untuk policy kupon.
pub(crate) async fn pastikan_kepemilikan_kupon(
    user: &User,
    id: u64,
    cek: fn(&User, &Coupon) -> bool,
) -> laravel::Result<()> {
    let Some(kupon) = Coupon::find(id).await? else {
        return Ok(());
    };
    if user.can(cek, &kupon).await? || user.role == Role::Admin {
        return Ok(());
    }
    user.authorize(cek, &kupon).await
}

/// Padanan `pastikan_kepemilikan_kursus` untuk policy artikel.
pub(crate) async fn pastikan_kepemilikan_artikel(
    user: &User,
    id: u64,
    cek: fn(&User, &Article) -> bool,
) -> laravel::Result<()> {
    let Some(artikel) = Article::find(id).await? else {
        return Ok(());
    };
    if user.can(cek, &artikel).await? || user.role == Role::Admin {
        return Ok(());
    }
    user.authorize(cek, &artikel).await
}
