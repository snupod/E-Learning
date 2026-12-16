use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("notifications", |table| {
            table.id();
            table
                .enumeration(
                    "type",
                    [
                        "course_welcome",
                        "course_congrats",
                        "announcement",
                        "discussion_question",
                        "discussion_reply",
                        "review_reply",
                        "system",
                    ],
                )
                .default("system");
            table.string("title").length(160);
            table.string("body").length(1000).default("");
            table.json("ref").nullable();
            table.timestamp("read_at").nullable();
            table
                .foreign_id("user_id")
                .references("users")
                .cascade_on_delete();
            table.timestamps();

            table.index(["user_id", "created_at"]);
            table.index(["user_id", "read_at", "created_at"]);
        })
        .await
}
