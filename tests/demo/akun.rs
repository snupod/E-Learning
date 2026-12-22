//! Command `demo:akun`: akun demo tiap peran yang langsung bisa dipakai masuk.

use app::demo::akun::{DAFTAR_AKUN, EMAIL_ADMIN, SANDI};
use app::modules::identitas::models::User;
use laravel::db::{self, values};
use laravel::testing::prelude::*;

use super::dukungan;

/// Akun tiap peran dibuat sekali (idempoten) dan bisa dipakai login.
#[laravel::test(app = dukungan::aplikasi_demo)]
async fn sukses_demo_akun_bisa_masuk(app: Application) -> laravel::Result<()> {
    app.command("demo:akun").await.assert_successful();
    app.command("demo:akun").await.assert_successful();

    app.assert_database_count("users", DAFTAR_AKUN.len() as u64).await;

    for akun in DAFTAR_AKUN {
        let pengguna = User::query()
            .filter(User::email.eq(akun.email))
            .first()
            .await?
            .expect("akun demo");

        app.post("/login")
            .form([("email", akun.email), ("password", SANDI)])
            .await
            .assert_redirect()
            .assert_authenticated_as(&pengguna);
    }

    Ok(())
}

/// Akun demo ikut tersimpan di baseline, jadi tetap bisa masuk setelah reset.
#[laravel::test(app = dukungan::aplikasi_demo)]
async fn sukses_demo_akun_tetap_ada_setelah_reset(app: Application) -> laravel::Result<()> {
    dukungan::hapus_baseline().await?;
    app.command("demo:akun").await.assert_successful();
    app.command("demo:persiapan").await.assert_successful();

    db::table("users").update(values! { name: "Nama Setelah Demo" }).await?;

    app.command("demo:reset").await.assert_successful();

    app.post("/login")
        .form([("email", EMAIL_ADMIN), ("password", SANDI)])
        .await
        .assert_redirect();

    Ok(())
}
