//! Tabel token SSO milik identitas: token sekali pakai 60 detik untuk memindahkan
//! sesi ke aplikasi ekosistem. Hanya hash token yang disimpan; `used_at` menandai
//! token yang sudah ditukar (klaim atomik di lapisan aksi).

use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("sso_tokens", |table| {
            table.id();
            table.string("token_hash").unique();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("app_id").default("ai-tools");
            table.timestamp("expires_at").index();
            table.timestamp("used_at").nullable();
            table.string("user_agent").default("");
        })
        .await
}
