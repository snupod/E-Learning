//! Audit pola `update!` (2026-12-16): ubah profil & admin pengguna harus
//! benar-benar tertulis di DB (baca ulang), bukan hanya di struct memori.

use app::modules::identitas::actions::{UbahProfil, ubah_pengguna_admin, ubah_profil};
use app::modules::identitas::models::{Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn audit_update_identitas_tersimpan_di_db(_app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    ubah_profil(
        user.id,
        UbahProfil {
            name: Some("Nama Audit Baru".to_owned()),
            bio: Some("bio hasil audit".to_owned()),
            avatar_url: Some("https://cdn.example.com/audit/avatar.png".to_owned()),
        },
    )
    .await
    .expect("ubah profil harus sukses");

    let terbaca = User::find(user.id).await?.expect("pengguna harus ada");
    assert_eq!(terbaca.name, "Nama Audit Baru");
    assert_eq!(terbaca.bio, "bio hasil audit");
    assert_eq!(terbaca.avatar_url, "https://cdn.example.com/audit/avatar.png");

    ubah_pengguna_admin(user.id, Some(Role::Mentor), Some(false))
        .await
        .expect("ubah pengguna admin harus sukses");

    let terbaca = User::find(user.id).await?.expect("pengguna harus ada");
    assert_eq!(terbaca.role, Role::Mentor);
    assert!(!terbaca.is_active);

    Ok(())
}
