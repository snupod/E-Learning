use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("articles", |table| {
            table.id();
            table.string("title").length(160);
            table.string("slug").unique();
            table.string("excerpt").length(300).default("");
            table.long_text("content");
            table.string("cover_url").length(500).nullable();
            table.enumeration("status", ["draft", "published"]).default("draft");
            table.timestamp("published_at").nullable();
            table
                .foreign_id("author_id")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamps();

            table.index(["status", "published_at"]);
            table.index(["status", "created_at"]);
        })
        .await
}
