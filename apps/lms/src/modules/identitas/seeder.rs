//! Seeder modul identitas: akun admin awal dari env, aman dijalankan ulang.
//!
//! Atur lewat env: `ADMIN_NAME` (bawaan "Administrator"), `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
//! Bila email/sandi kosong, seeder melewatkan diri (hanya mencatat info) supaya
//! `migrate:fresh --seed` di lingkungan tanpa identitas admin tetap aman.
//! Bila email sudah terdaftar, akun itu tidak diubah (tidak mempromosikan diam-diam).

use laravel::model::create;

use super::domain::akun::normalisasi_email;
use super::models::{Role, User};
use crate::config::identitas::Identitas;

/// Buat admin awal bila dikonfigurasi lewat section config `Identitas`.
/// Dipanggil oleh seeder utama aplikasi.
pub async fn jalan() -> laravel::Result<()> {
    let config = laravel::config();
    let identitas: &Identitas = config.section();
    let email = identitas.admin_email.clone().unwrap_or_default();
    let sandi = identitas.admin_password.clone().unwrap_or_default();
    let email = normalisasi_email(&email);
    if email.is_empty() || sandi.is_empty() {
        tracing::info!("seeder identitas dilewati: ADMIN_EMAIL/ADMIN_PASSWORD belum diatur");
        return Ok(());
    }
    let name = identitas
        .admin_name
        .clone()
        .map(|nilai| nilai.trim().to_owned())
        .filter(|nilai| !nilai.is_empty())
        .unwrap_or_else(|| "Administrator".to_owned());

    User::first_or_create(
        User::email.eq(&email),
        create!(User {
            name: &name,
            email: &email,
            email_verified_at: laravel::now(),
            password: sandi.as_str(),
            password_set: true,
            role: Role::Admin,
        }),
    )
    .await?;
    Ok(())
}
