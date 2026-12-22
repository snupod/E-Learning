//! Akun demo: satu pengguna untuk tiap peran supaya demo yang baru dipulihkan bisa
//! langsung dicoba dari sudut pandang siswa, mentor, maupun admin.

use laravel::model::create;

use crate::modules::identitas::models::{Role, User};

/// Sandi bersama semua akun demo.
pub const SANDI: &str = "demo-lms";

/// Email akun admin demo, akun demo yang sudah ada sejak mode demo dibuat.
pub const EMAIL_ADMIN: &str = "demo@lms.test";

/// Satu akun demo untuk sebuah peran.
pub struct Akun {
    /// Nama tampilan akun.
    pub nama: &'static str,
    /// Email untuk masuk.
    pub email: &'static str,
    /// Peran yang dipegang akun.
    pub peran: Role,
}

/// Akun demo untuk tiap peran, dari yang paling umum ke paling berkuasa.
pub const DAFTAR_AKUN: [Akun; 3] = [
    Akun {
        nama: "Siswa Demo",
        email: "siswa@lms.test",
        peran: Role::Student,
    },
    Akun {
        nama: "Mentor Demo",
        email: "mentor@lms.test",
        peran: Role::Mentor,
    },
    Akun {
        nama: "Admin Demo",
        email: EMAIL_ADMIN,
        peran: Role::Admin,
    },
];

/// Pastikan akun demo tiap peran ada. Aman dijalankan berulang: akun yang sudah ada
/// tidak diubah (termasuk sandinya).
pub async fn siapkan() -> laravel::Result<()> {
    for akun in DAFTAR_AKUN {
        User::first_or_create(
            User::email.eq(akun.email),
            create!(User {
                name: akun.nama,
                email: akun.email,
                email_verified_at: laravel::now(),
                password: SANDI,
                password_set: true,
                role: akun.peran,
                is_active: true,
            }),
        )
        .await?;
    }

    Ok(())
}
