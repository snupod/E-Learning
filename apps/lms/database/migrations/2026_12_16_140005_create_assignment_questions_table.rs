use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("assignment_questions", |table| {
            table.id();
            table.foreign_id("assignment_id").constrained().cascade_on_delete();
            table.string("prompt").length(500);
            table.json("options").nullable();
            table.big_integer("correct_index").nullable();
            table.boolean("is_multi").default(false);
            table.json("correct_indexes").nullable();
            table.integer("order").default(0);
            table.timestamps();

            table.index(["assignment_id", "order"]);
        })
        .await
}
