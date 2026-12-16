use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("quizzes", |table| {
            table.id();
            table.integer("pass_score").default(70);
            table.integer("max_attempts").default(3);
            table.boolean("show_answers").default(false);
            table
                .foreign_id("lecture_id")
                .constrained()
                .cascade_on_delete();
            table.timestamps();

            table.unique("lecture_id");
        })
        .await
}
