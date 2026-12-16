use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("discussion_replies", |table| {
            table.id();
            table.string("body").length(2000);
            table
                .foreign_id("thread_id")
                .references("discussions")
                .cascade_on_delete();
            table
                .foreign_id("user_id")
                .references("users")
                .restrict_on_delete();
            table
                .foreign_id("parent_reply_id")
                .nullable()
                .references("discussion_replies")
                .cascade_on_delete();
            table.timestamps();

            table.index(["thread_id", "created_at"]);
            table.index(["parent_reply_id"]);
            table.index(["user_id", "created_at"]);
        })
        .await
}
