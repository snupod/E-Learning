use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("pages", |table| {
            table.id();
            table.string("slug").unique();
            table.string("title").length(160).default("");
            table.long_text("content");
            table.timestamps();

            table.index(["slug"]);
        })
        .await
}
