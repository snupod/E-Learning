//! Smoke batch 3 end-to-end (pola `smoke_grup.rs`): cookie sesi login
//! identitas dibawa ke grup api untuk checkout AI mode mock -> dev-settle
//! -> kontrak `PemenuhOrderAi` -> ledger/langganan ai + orders/me.
//! Sekaligus bukti webhook publik tanpa auth dan semantik snapshot
//! `ai_orders.product_amount` (topup = nominal kredit; subscription =
//! duration_days rencana saat checkout).

use app::modules::ai::models::{AiCreditLedger, AiPricingSettings, AiSubscription, AiSubscriptionPlan, AlasanLedger};
use app::modules::identitas::models::User;
use app::modules::pembayaran::models::AiOrder;
use laravel::model::create;
use laravel::testing::prelude::*;

const SEHARI_MS: i64 = 86_400_000;

#[laravel::test]
async fn smoke_checkout_ai_topup_dan_subscription_hingga_ledger_orders_me(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(&user);

    // --- Webhook publik tanpa sesi: ditolak tanda tangan actions (403
    // "Signature webhook tidak valid"), bukan gerbang auth grup api.
    app.post("/api/payments/webhook")
        .json(json!({
            "order_id": "ai-smoke-x",
            "status_code": "200",
            "gross_amount": "25000.00",
            "signature_key": "tandasalah123",
            "transaction_status": "settlement",
        }))
        .await
        .assert_see("Signature webhook tidak valid");

    // --- Checkout topup katalog (produk bawaan dibuat muat_pengaturan)
    // lewat HTTP ai, mode mock (server key kosong).
    let checkout = app
        .post("/api/ai/billing/checkout")
        .with_cookies_from(&login)
        .json(json!({ "productId": "topup_25k" }))
        .await;
    checkout.assert_ok().assert_json_path("mock", true);
    let body: serde_json::Value = checkout.json();
    let order_id = body["orderId"]
        .as_str()
        .expect("respons checkout wajib membawa orderId")
        .to_owned();

    // Baris order snapshot: kind topup, amount = nominal kredit.
    let order = AiOrder::first_where(AiOrder::order_id.eq(order_id.clone()))
        .await?
        .expect("order topup harus tersimpan");
    assert_eq!(order.product_kind, "topup");
    assert_eq!(order.product_amount, 25_000);
    assert_eq!(order.status, "pending");

    // --- Dev-settle HTTP (mock): settlement + fulfillment kontrak.
    app.post("/api/ai/billing/dev-settle")
        .with_cookies_from(&login)
        .json(json!({ "orderId": order_id }))
        .await
        .assert_ok()
        .assert_json_path("status", "settlement");

    let order = AiOrder::first_where(AiOrder::order_id.eq(order_id.clone()))
        .await?
        .expect("order topup harus tetap ada");
    assert_eq!(order.status, "settlement", "order harus settled");
    assert!(!order.fulfillment_pending, "fulfillment harus tuntas");

    // Ledger ai tercredit sebesar amount produk (mikro-IDR).
    let entri = AiCreditLedger::first_where(
        AiCreditLedger::user_id.eq(user.id)
            & AiCreditLedger::order_id.eq(order_id.clone())
            & AiCreditLedger::reason.eq(AlasanLedger::Purchase),
    )
    .await?
    .expect("entri ledger purchase harus ada");
    assert_eq!(entri.delta_micro, 25_000 * 1_000_000);

    // --- Leg subscription: plan dibuat lewat model ai; product_amount
    // snapshot = duration_days rencana (30), durasi kontrak berasal dari
    // snapshot itu, bukan tebakan pembayaran.
    let settings = AiPricingSettings::first_where(AiPricingSettings::key.eq("default"))
        .await?
        .expect("settings bawaan harus ada setelah checkout pertama");
    create!(AiSubscriptionPlan {
        settings_id: settings.id,
        plan_id: "pro_monthly_smoke".to_owned(),
        label: "Pro Smoke".to_owned(),
        duration_days: 30,
        price: 49_000,
        original_price: None,
        discount_label: None,
        urutan: 99,
        ..
    })
    .await?;

    let checkout_sub = app
        .post("/api/ai/billing/checkout")
        .with_cookies_from(&login)
        .json(json!({ "productId": "pro_monthly_smoke" }))
        .await;
    checkout_sub.assert_ok();
    let body_sub: serde_json::Value = checkout_sub.json();
    let order_sub = body_sub["orderId"]
        .as_str()
        .expect("checkout subscription wajib membawa orderId")
        .to_owned();

    let order_row = AiOrder::first_where(AiOrder::order_id.eq(order_sub.clone()))
        .await?
        .expect("order subscription harus tersimpan");
    assert_eq!(order_row.product_kind, "subscription");
    assert_eq!(order_row.product_amount, 30, "amount subscription = durasi hari");

    app.post("/api/ai/billing/dev-settle")
        .with_cookies_from(&login)
        .json(json!({ "orderId": order_sub }))
        .await
        .assert_ok();

    let sub = AiSubscription::first_where(AiSubscription::user_id.eq(user.id))
        .await?
        .expect("langganan harus terbit");
    assert_eq!(sub.last_order_id, order_sub);
    assert!(sub.applied_order_ids.0.iter().any(|o| o == &order_sub));
    let durasi_ms = sub.expires_at.as_millisecond() - sub.started_at.as_millisecond();
    assert_eq!(durasi_ms, 30 * SEHARI_MS, "durasi = snapshot 30 hari");

    // --- GET orders/me memuat kedua order (kontrak pembayaran nyata,
    // bukan stub galat) dan membawa nomor invoice topup.
    let riwayat = app.get("/api/ai/billing/orders/me").with_cookies_from(&login).await;
    riwayat.assert_ok().assert_see(&order_id).assert_see(&order_sub);
    let body_me: serde_json::Value = riwayat.json();
    let items = body_me["items"].as_array().expect("orders/me: {items:[...]}");
    assert_eq!(items.len(), 2);
    assert!(
        items.iter().any(|i| i["invoiceNumber"].is_string()),
        "order settled harus punya nomor invoice: {body_me}"
    );

    Ok(())
}
