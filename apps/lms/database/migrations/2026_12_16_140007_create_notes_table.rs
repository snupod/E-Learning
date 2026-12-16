use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("notes", |table| {
            table.id();
            table
                .foreign_id("user_id")
                .references("users")
                .restrict_on_delete();
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table
                .foreign_id("lecture_id")
                .references("lectures")
                .cascade_on_delete();
            table.long_text("body");
            table.timestamps();

            table.unique(["user_id", "course_id", "lecture_id"]);
            table.index(["user_id", "course_id", "updated_at"]);
        })
        .await
}
