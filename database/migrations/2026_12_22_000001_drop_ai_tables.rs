use laravel::db::Transaction;

/// Hapus seluruh tabel modul ai lama (termasuk order AI yang dulu ditulis
/// pembayaran). Forward-only: database yang sudah termigrasi ikut bersih.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    // Urutan anak ke induk: ai_topup_products/ai_subscription_plans -> ai_pricing_settings,
    // ai_messages -> ai_sessions.
    tx.query(
        "DROP TABLE IF EXISTS ai_topup_products, ai_subscription_plans, ai_messages, ai_sessions, \
         ai_pricing_settings, ai_subscriptions, ai_credit_ledger, ai_usage_daily, ai_orders",
    )
    .statement()
    .await?;

    Ok(())
}
