use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("contact_messages", |table| {
            table.id();
            table.string("name").length(160);
            table.string("email").length(254);
            table.string("organization").length(160).default("");
            table.string("topic").length(80);
            table.string("message").length(1500);
            table.boolean("handled").default(false);
            table.timestamps();

            table.index(["created_at"]);
            table.index(["handled", "created_at"]);
        })
        .await
}
