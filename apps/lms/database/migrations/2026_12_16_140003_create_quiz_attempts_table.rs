use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("quiz_attempts", |table| {
            table.id();
            table.foreign_id("enrollment_id").constrained().cascade_on_delete();
            table
                .foreign_id("lecture_id")
                .references("lectures")
                .cascade_on_delete();
            table
                .foreign_id("user_id")
                .references("users")
                .restrict_on_delete();
            table.json("answers").default("[]");
            table.json("essay_answers").default("[]");
            table.integer("score").default(0);
            table.boolean("passed").default(false);
            table
                .enumeration("status", ["auto", "pending", "graded"])
                .default("auto");
            table.string("feedback").length(2000).nullable();
            table
                .foreign_id("graded_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp("graded_at").nullable();
            table.timestamps();

            table.index(["enrollment_id", "lecture_id", "created_at"]);
            table.index(["user_id", "created_at"]);
            table.index(["lecture_id", "status"]);
        })
        .await
}
