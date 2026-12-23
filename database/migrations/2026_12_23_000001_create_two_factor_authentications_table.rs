//! Tabel 2FA milik identitas: satu baris per pengguna (`user_id` unik).
//! `secret` disimpan terenkripsi (APP_KEY) lewat kolom `Encrypted<String>`; kode
//! pemulihan disimpan sebagai JSON daftar hash sandi (bukan plaintext).
//! `confirmed_at` kosong berarti pengaturan belum dikonfirmasi kode TOTP.

use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("two_factor_authentications", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.text("secret");
            table.text("recovery_codes");
            table.timestamp("confirmed_at").nullable();
            table.timestamps();

            table.unique(["user_id"]);
        })
        .await
}
