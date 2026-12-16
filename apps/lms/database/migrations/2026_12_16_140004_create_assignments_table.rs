use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("assignments", |table| {
            table.id();
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table
                .foreign_id("mentor_id")
                .references("users")
                .restrict_on_delete();
            table
                .foreign_id("sub_section_id")
                .nullable()
                .references("sub_sections")
                .null_on_delete();
            table
                .foreign_id("section_id")
                .nullable()
                .references("sections")
                .null_on_delete();
            table.integer("order").default(0);
            table.string("title").length(160);
            table.long_text("instructions");
            table
                .enumeration("type", ["essay", "mcq"])
                .default("essay");
            table.boolean("is_preview").default(false);
            table.timestamp("due_at").nullable();
            table.integer("max_score").default(100);
            table.integer("pass_score").default(70);
            table.integer("max_attempts").default(3);
            table.boolean("show_answers").default(false);
            table.timestamps();

            table.index(["course_id", "created_at"]);
            table.index(["section_id", "order"]);
            table.index(["sub_section_id", "order"]);
        })
        .await
}
