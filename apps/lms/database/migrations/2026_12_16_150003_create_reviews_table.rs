use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("reviews", |table| {
            table.id();
            table.integer("rating");
            table.string("review").length(1000).default("");
            table.string("mentor_reply").length(1000).default("");
            table.timestamp("replied_at").nullable();
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table
                .foreign_id("user_id")
                .references("users")
                .restrict_on_delete();
            table.timestamps();

            table.unique(["user_id", "course_id"]);
            table.index(["course_id", "created_at"]);
        })
        .await
}
