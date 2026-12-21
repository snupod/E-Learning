//! Akun demo: satu pengguna admin supaya demo yang baru dipulihkan langsung bisa dipakai masuk.

use laravel::model::create;

use crate::modules::identitas::models::{Role, User};

/// Email akun demo.
pub const EMAIL: &str = "demo@lms.test";

/// Sandi akun demo.
pub const SANDI: &str = "demo-lms";

/// Pastikan akun admin demo ada. Aman dijalankan berulang: akun yang sudah ada
/// tidak diubah (termasuk sandinya).
pub async fn siapkan() -> laravel::Result<()> {
    User::first_or_create(
        User::email.eq(EMAIL),
        create!(User {
            name: "Admin Demo",
            email: EMAIL,
            email_verified_at: laravel::now(),
            password: SANDI,
            password_set: true,
            role: Role::Admin,
            is_active: true,
        }),
    )
    .await?;

    Ok(())
}
