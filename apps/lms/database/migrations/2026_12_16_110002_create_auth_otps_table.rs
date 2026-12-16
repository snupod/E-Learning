//! Tabel OTP milik identitas: satu baris per `(email, purpose)`.
//! Kemunduran dari indeks Mongo lama yang tidak unik: kini unik agar upsert OTP
//! pendaftaran (“ganti kode lama”) terpenuhi secara atomik oleh basis data.
//! Purpose bebas: `register` dan `reset:<hash challenge>` untuk pemulihan.

use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("auth_otps", |table| {
            table.id();
            table.string("email");
            table.string("code_hash");
            table.string("purpose").default("register");
            table.timestamp("expires_at").index();
            table.integer("attempts").default(0);
            table.timestamps();

            table.unique(["email", "purpose"]);
        })
        .await
}
