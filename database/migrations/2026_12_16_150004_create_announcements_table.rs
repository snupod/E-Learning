use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("announcements", |table| {
            table.id();
            table.string("title").length(160);
            table.text("body");
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table
                .foreign_id("author_id")
                .references("users")
                .restrict_on_delete();
            table.timestamps();

            table.index(["course_id", "created_at"]);
        })
        .await
}
