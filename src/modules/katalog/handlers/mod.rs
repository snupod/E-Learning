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

use super::actions::Pelaku;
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
