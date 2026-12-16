use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("earnings_ledger", |table| {
            table.id();
            table
                .foreign_id("transaction_id")
                .references("payments")
                .cascade_on_delete();
            table
                .foreign_id("mentor_id")
                .references("users")
                .restrict_on_delete();
            table.big_integer("gross");
            table.double("platform_fee_percent");
            table.big_integer("net");
            table.timestamp("settled_at").nullable();
            table.timestamps();

            table.unique("transaction_id");
            table.index(["mentor_id", "created_at"]);
        })
        .await
}
