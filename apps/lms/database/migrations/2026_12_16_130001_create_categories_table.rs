use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("categories", |table| {
            table.id();
            table.string("name");
            table.string("slug").unique();
            table.string("description").length(300).default("");
            table.timestamps();

            table.index("name");
        })
        .await
}
