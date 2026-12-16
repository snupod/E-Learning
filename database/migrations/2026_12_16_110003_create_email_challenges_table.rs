//! Tabel challenge email milik identitas: sesi tertunda (pendaftaran / tautan Google)
//! yang menunggu verifikasi kode. Tanpa timestamps, mengikuti bentuk lama
//! (`expires_at` adalah umur sesi); kedaluwarsa dibersihkan saat diambil/diakses,
//! bukan TTL index Mongo seperti dulu.

use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("email_challenges", |table| {
            table.id();
            table.string("token_hash").unique();
            table.string("email").index();
            table.string("code_hash");
            table.string("name").nullable();
            table.string("password_hash").nullable();
            table.string("google_subject").nullable();
            table.foreign_id("user_id").nullable().constrained().cascade_on_delete();
            table.integer("attempts").default(0);
            table.integer("send_count").default(1);
            table.timestamp("code_expires_at");
            table.timestamp("resend_available_at");
            table.timestamp("expires_at").index();
        })
        .await
}
