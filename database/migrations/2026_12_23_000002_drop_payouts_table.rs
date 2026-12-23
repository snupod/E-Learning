use laravel::db::Transaction;

/// Hapus tabel payouts: alur payout dihapus dari aplikasi, pencairan ke mentor
/// dilakukan manual di luar aplikasi. Pendapatan mentor tetap di
/// `earnings_ledger`. Forward-only: database yang sudah termigrasi ikut bersih.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query("DROP TABLE IF EXISTS payouts").statement().await?;

    Ok(())
}
