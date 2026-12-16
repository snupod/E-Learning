//! Handler HTTP modul pembayaran: hanya menerjemahkan HTTP menjadi panggilan aksi.

pub mod halaman;
pub mod invoices;
pub mod payments;
pub mod payouts;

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
