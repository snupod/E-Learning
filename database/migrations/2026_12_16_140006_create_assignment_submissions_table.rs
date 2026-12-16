use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("assignment_submissions", |table| {
            table.id();
            table.foreign_id("assignment_id").constrained().cascade_on_delete();
            table
                .foreign_id("course_id")
                .references("courses")
                .cascade_on_delete();
            table
                .foreign_id("student_id")
                .references("users")
                .restrict_on_delete();
            table.long_text("text");
            table.string("file_key").length(255).nullable();
            table.string("file_name").length(180).nullable();
            table.json("answers").default("[]");
            table
                .enumeration("status", ["submitted", "graded"])
                .default("submitted");
            table.integer("score").nullable();
            table.integer("attempts_used").default(0);
            table.boolean("passed").default(false);
            table.integer("correct_count").default(0);
            table.integer("total_questions").default(0);
            table.string("feedback").length(2000).default("");
            table
                .foreign_id("graded_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp("graded_at").nullable();
            table.timestamps();

            table.unique(["assignment_id", "student_id"]);
            table.index(["course_id", "student_id"]);
            table.index(["student_id", "course_id"]);
        })
        .await
}
