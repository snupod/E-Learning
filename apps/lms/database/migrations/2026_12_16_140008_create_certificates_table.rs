use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("certificates", |table| {
            table.id();
            table.string("code").length(32).unique();
            table
                .foreign_id("user_id")
                .references("users")
                .restrict_on_delete();
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table
                .foreign_id("mentor_id")
                .references("users")
                .restrict_on_delete();
            // Diisi saat render selesai; NULL selama status processing (deviasi skema lama).
            table.string("pdf_key").length(255).nullable();
            table.timestamp("issued_at");
            table.string("platform").default("lms");
            table
                .enumeration("status", ["processing", "ready"])
                .default("ready");
            table.json("meta").nullable();
            table.timestamp("lease_until").nullable();
            table.integer("attempts").default(0);
            table.timestamps();

            table.unique(["user_id", "course_id"]);
            table.index(["user_id", "issued_at"]);
            table.index(["status", "lease_until"]);
        })
        .await
}
