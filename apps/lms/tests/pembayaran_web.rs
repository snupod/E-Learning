//! Feature test halaman web pembayaran + ai: GET /ai/billing terautentikasi
//! render props Inertia, GET /ai workspace, GET /payment/finish smoke.
//! Memakai registrasi aplikasi nyata (`src/routes/web.rs`).

use app::modules::identitas::models::User;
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
async fn ai_billing_terautentikasi_render_props_dan_tamu_dialihkan(app: Application) -> laravel::Result<()> {
    // Tanpa login: Authenticate mengalihkan ke halaman masuk.
    app.get("/ai/billing").await.assert_redirect();
    app.get("/ai").await.assert_redirect();

    let user = app.scope(buat_user).await?;
    let login = login(&app, &user).await;

    app.get("/ai/billing")
        .with_cookies_from(&login)
        .await
        .assert_inertia()
        .component("Ai/Tagihan")
        .has("usage")
        .has("products")
        .has("orders")
        .has("auth.user");

    app.get("/ai")
        .with_cookies_from(&login)
        .await
        .assert_inertia()
        .component("Ai/Workspace")
        .has("sessions")
        .has("session")
        .has("usage");

    Ok(())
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
