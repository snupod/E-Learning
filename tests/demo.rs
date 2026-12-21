//! Mode demo: baseline tabel bayangan dan pemulihan saat logout.
//!
//! Satu test utuh pada database demo terpisah (`lms_demo_test`): fitur ini
//! membuat/menghapus tabel saat runtime (DDL), sedangkan DDL MariaDB melakukan
//! implicit commit sehingga tidak bisa hidup di dalam transaksi isolasi test
//! biasa (lihat `app::testing::configure_tanpa_refresh`).

use app::modules::identitas::models::User;
use app::modules::katalog::models::Course;
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

/// Aplikasi test mode demo. Proses test ini memakai database demo terpisah
/// (`lms_demo_test`) di server database yang sama; nama database diturunkan
/// dari `DATABASE_URL` (environment proses di CI, atau `.env.testing`) agar
/// kredensial tidak pernah masuk repo.
fn aplikasi_demo() -> laravel::Application {
    let dasar = std::env::var("DATABASE_URL")
        .ok()
        .or_else(url_dari_env_testing)
        .expect("DATABASE_URL di environment test atau .env.testing");
    let (tanpa_nama, _) = dasar.rsplit_once('/').expect("DATABASE_URL berbentuk .../nama");
    // Safety: binary test ini hanya punya satu test, dan dipanggil sebelum
    // aplikasi atau thread lain membaca environment.
    unsafe { std::env::set_var("DATABASE_URL", format!("{tanpa_nama}/lms_demo_test")) };
    app::testing::configure_tanpa_refresh()
        .with_envs([("DEMO_MODE", "true")])
        .create()
}

/// `DATABASE_URL` dari `.env.testing` bila berkasnya ada.
fn url_dari_env_testing() -> Option<String> {
    std::fs::read_to_string(".env.testing")
        .ok()?
        .lines()
        .find_map(|baris| baris.strip_prefix("DATABASE_URL="))
        .map(str::trim)
        .filter(|nilai| !nilai.is_empty())
        .map(str::to_owned)
}

async fn kursus_uji(mentor: &User, slug: &str) -> laravel::Result<Course> {
    let kategori_id: Option<u64> = None;
    create!(Course {
        title: "Kursus Demo Uji",
        slug: slug.to_owned(),
        summary: "Ringkasan kursus demo uji",
        description: "Deskripsi kursus demo uji.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: kategori_id,
        ..
    })
    .await
}

#[laravel::test(app = aplikasi_demo)]
async fn sukses_demo_memulihkan_data_saat_logout(app: Application) -> laravel::Result<()> {
    // `migrate` membuat database bila belum ada; `migrate:fresh` menjamin
    // kondisi awal bersih di setiap putaran.
    app.command("migrate").await.assert_successful();
    app.command("migrate:fresh").await.assert_successful();

    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    // Tanpa baseline, pemulihan ditolak dan data utuh.
    assert!(app::demo::pulihkan().await.is_err());
    assert!(User::find(user.id).await?.is_some());

    app::demo::ambil_snapshot().await?;

    // Data yang dibuat pengunjung sesudah baseline.
    let kursus = kursus_uji(&user, "kursus-demo-logout").await?;

    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok();

    app.post("/logout")
        .with_cookies_from(&login)
        .await
        .assert_redirect_to("/login");

    assert!(
        Course::find(kursus.id).await?.is_none(),
        "kursus buatan pengunjung harus hilang setelah logout"
    );
    assert!(
        User::find(user.id).await?.is_some(),
        "akun baseline harus kembali setelah logout"
    );
    Ok(())
}
