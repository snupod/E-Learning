//! Handler HTTP modul belajar: hanya menerjemahkan HTTP menjadi panggilan aksi.

pub mod assignments;
pub mod certificates;
pub mod enrollments;
pub mod halaman;
pub mod learning;
pub mod mentor_assignments;
pub mod notes;
pub mod quiz_grading;

use super::actions::Pelaku;
use crate::modules::identitas::models::{Role, User};

/// Pelaku dari pengguna terotentikasi; peran dibaca dari model identitas
/// (satu-satunya penerjemah peran untuk modul ini).
pub(crate) fn pelaku(user: &User) -> Pelaku {
    Pelaku {
        user_id: user.id,
        admin: user.role == Role::Admin,
        mentor: matches!(user.role, Role::Mentor | Role::Admin),
    }
}

/// Sama dengan `pelaku`: flag admin adalah peran asli pengguna, bukan
/// paksa-true. Rute admin tetap wajib dijaga guard peran oleh integrator.
pub(crate) fn pelaku_admin(user: &User) -> Pelaku {
    pelaku(user)
}
