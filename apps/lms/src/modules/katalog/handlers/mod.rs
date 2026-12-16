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
use crate::modules::identitas::models::{Role, User};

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
