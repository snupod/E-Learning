use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("lecture_progress", |table| {
            table.id();
            table.foreign_id("enrollment_id").constrained().cascade_on_delete();
            table
                .foreign_id("lecture_id")
                .references("lectures")
                .cascade_on_delete();
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table.boolean("completed").default(false);
            table.integer("position_sec").default(0);
            table.timestamp("video_started_at").nullable();
            table.boolean("video_finished").default(false);
            table.timestamp("last_watched_at").nullable();
            table.timestamp("completed_at").nullable();
            table.timestamps();

            table.unique(["enrollment_id", "lecture_id"]);
            table.index(["course_id", "completed"]);
        })
        .await
}
