use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("enrollments", |table| {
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
                .enumeration("source", ["free", "purchased", "manual"])
                .default("free");
            table.integer("progress_percent").default(0);
            table
                .foreign_id("last_lecture_id")
                .nullable()
                .references("lectures")
                .null_on_delete();
            table.timestamp("completed_at").nullable();
            table.timestamps();

            table.unique(["user_id", "course_id"]);
            table.index(["course_id"]);
            table.index(["user_id", "created_at"]);
        })
        .await
}
