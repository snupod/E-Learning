use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("payouts", |table| {
            table.id();
            table
                .foreign_id("mentor_id")
                .references("users")
                .restrict_on_delete();
            table.big_integer("amount");
            table
                .enumeration("status", ["pending", "paid", "rejected"])
                .default("pending");
            table.string("bank_info").length(200);
            table.string("admin_note").length(300).default("");
            table
                .foreign_id("processed_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp("processed_at").nullable();
            table.timestamps();

            table.index(["mentor_id", "created_at"]);
            table.index(["status", "created_at"]);
        })
        .await
}
