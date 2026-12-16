use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("lectures", |table| {
            table.id();
            table.string("title").length(160);
            table
                .enumeration("type", ["video", "article", "quiz", "file", "discussion"]);
            table.long_text("content_body").nullable();
            table.string("video_key").default("");
            table.string("material_key").default("");
            table.string("material_name").length(180).nullable();
            table.boolean("material_downloadable").default(false);
            table.integer("duration_sec").default(0);
            table.boolean("is_preview").default(false);
            table.integer("order").default(0);
            table.foreign_id("course_id").constrained().cascade_on_delete();
            table.foreign_id("section_id").constrained().cascade_on_delete();
            table
                .foreign_id("sub_section_id")
                .nullable()
                .constrained()
                .null_on_delete();
            table.timestamps();

            table.index(["section_id", "order"]);
            table.index(["course_id", "section_id"]);
            table.index(["sub_section_id", "order"]);
        })
        .await
}
