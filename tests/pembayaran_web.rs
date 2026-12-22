//! Feature test halaman web pembayaran: GET /payment/finish smoke.
//! Memakai registrasi aplikasi nyata (`src/routes/web.rs`).

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::Course;
use app::modules::pembayaran::models::Payment;
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn buat_user() -> laravel::Result<User> {
    create!(User::factory() { password: "password", is_active: true }).await
}

async fn login(app: &Application, user: &User) -> laravel::testing::TestResponse {
    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(user);
    login
}

#[laravel::test]
async fn payment_finish_smoke_tamu_dan_terautentikasi(app: Application) -> laravel::Result<()> {
    // Publik seperti UI lama: status dari query Midtrans, tanpa detail.
    app.get("/payment/finish?order_id=uji-123&transaction_status=pending")
        .await
        .assert_inertia()
        .component("Pembayaran/PaymentFinish")
        .equals("orderId", "uji-123")
        .equals("status", "pending")
        .has("payment");

    // Terautentikasi tanpa order milik: tetap render generik (sync gagal
    // ditelan handler), bukan galat.
    let user = app.scope(buat_user).await?;
    let login = login(&app, &user).await;
    app.get("/payment/finish?order_id=tidak-ada&transaction_status=settlement")
        .with_cookies_from(&login)
        .await
        .assert_inertia()
        .component("Pembayaran/PaymentFinish")
        .equals("status", "settlement");

    Ok(())
}

#[laravel::test]
async fn admin_pembayaran_menampilkan_agregat_pendapatan_lunas(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let course = create!(Course {
        title: "Kursus Halaman Pembayaran",
        slug: format!("web-pembayaran-{}", mentor.id),
        summary: "Ringkasan uji halaman pembayaran",
        description: "Deskripsi uji halaman pembayaran yang cukup panjang",
        price: 50_000,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: None,
        ..
    })
    .await?;
    for (order_id, gross, status) in [
        ("WEB-LUNAS-1", 90_000, "settlement"),
        ("WEB-LUNAS-2", 10_000, "settlement"),
        ("WEB-PENDING", 777_000, "pending"),
    ] {
        create!(Payment {
            user_id: siswa.id,
            course_id: course.id,
            mentor_id: mentor.id,
            order_id,
            gross_amount: gross,
            status,
            ..
        })
        .await?;
    }

    // Header memakai agregat seluruh pembayaran lunas, bukan hanya halaman ini.
    app.get("/admin/pembayaran")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Pembayaran")
        .equals("total", 3)
        .equals("pendapatan.total", 100_000)
        .equals("pendapatan.jumlah", 2)
        .etc();

    Ok(())
}
