use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("sub_sections", |table| {
            table.id();
            table.string("title").length(120);
            table.integer("order").default(0);
            table.foreign_id("course_id").constrained().cascade_on_delete();
            table.foreign_id("section_id").constrained().cascade_on_delete();
            table.timestamps();

            table.index(["section_id", "order"]);
            table.index(["course_id", "section_id"]);
        })
        .await
}
