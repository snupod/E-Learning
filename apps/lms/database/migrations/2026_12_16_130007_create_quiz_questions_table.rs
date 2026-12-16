use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("quiz_questions", |table| {
            table.id();
            table.string("prompt").length(500);
            table.enumeration("question_type", ["mcq", "essay"]).default("mcq");
            table.json("options").nullable();
            table.big_integer("answer_index").nullable();
            table.integer("order").default(0);
            table.foreign_id("quiz_id").constrained().cascade_on_delete();
            table.timestamps();

            table.index(["quiz_id", "order"]);
        })
        .await
}
