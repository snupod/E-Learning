use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("media", |table| {
            table.id();
            table.string("key").unique();
            table
                .enumeration(
                    "kind",
                    [
                        "video",
                        "thumbnail",
                        "avatar",
                        "material",
                        "image",
                        "attachment",
                        "certificates",
                    ],
                );
            table.string("mime");
            table.big_integer("size_bytes").unsigned().default(0);
            table
                .foreign_id("owner_user_id")
                .nullable()
                .references("users")
                .null_on_delete();
            // Tautan advisori tanpa FK: konteks course dipakai matriks otorisasi
            // domain (pemilik/terdaftar diturunkan pemanggil), bukan constraint DB.
            table.big_integer("course_id").unsigned().nullable().index();
            table.string("attachment_ref").nullable();
            table.string("thumbnail_key").nullable();
            table
                .enumeration("status", ["pending", "ready", "thumbnail_queued"])
                .default("pending");
            table.timestamps();

            table.index(["kind", "status"]);
            table.index(["owner_user_id", "status"]);
        })
        .await
}
