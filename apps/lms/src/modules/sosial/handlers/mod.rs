//! Handler HTTP modul sosial: hanya menerjemahkan HTTP menjadi panggilan aksi.

pub mod diskusi;
pub mod halaman;
pub mod notifikasi;
pub mod pengumuman;
pub mod ulasan;

use super::actions::Pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::belajar::actions as belajar_actions;
use crate::modules::identitas::models::{Role, User};

/// Pelaku dari pengguna terotentikasi. Peran adalah milik modul identitas.
pub(crate) fn pelaku(user: &User) -> Pelaku {
    Pelaku {
        user_id: user.id,
        admin: user.role == Role::Admin,
        mentor: matches!(user.role, Role::Mentor | Role::Admin),
    }
}

/// Status peserta course untuk guard forum/ulasan/pengumuman, dari actions
/// publik modul belajar (`apakah_terdaftar`).
pub(crate) async fn terdaftar(user_id: u64, course_id: u64) -> laravel::Result<bool> {
    belajar_actions::apakah_terdaftar(user_id, course_id)
        .await
        .map_err(ke_galat_framework)
}

/// Penerima fan-out pengumuman (semua peserta course), dari actions publik
/// modul belajar (`daftar_penerima_pengumuman`).
pub(crate) async fn penerima_pengumuman(course_id: u64) -> laravel::Result<Vec<u64>> {
    belajar_actions::daftar_penerima_pengumuman(course_id)
        .await
        .map_err(ke_galat_framework)
}
