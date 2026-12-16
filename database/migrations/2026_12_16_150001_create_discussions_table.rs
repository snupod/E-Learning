use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("discussions", |table| {
            table.id();
            table.string("body").length(2000);
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table
                .foreign_id("lecture_id")
                .nullable()
                .references("lectures")
                .null_on_delete();
            table
                .foreign_id("user_id")
                .references("users")
                .restrict_on_delete();
            table.timestamps();

            table.index(["course_id", "created_at"]);
            table.index(["lecture_id"]);
            table.index(["user_id", "created_at"]);
        })
        .await
}
