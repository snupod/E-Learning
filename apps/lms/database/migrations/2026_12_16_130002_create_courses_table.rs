use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("courses", |table| {
            table.id();
            table.string("title").length(140);
            table.string("slug").unique();
            table.string("summary").length(300);
            table.long_text("description");
            table.foreign_id("mentor_id").references("users").restrict_on_delete();
            table
                .foreign_id("category_id")
                .nullable()
                .references("categories")
                .null_on_delete();
            table.big_integer("price").default(0);
            table
                .enumeration("difficulty", ["beginner", "intermediate", "advanced"])
                .default("beginner");
            table.enumeration("language", ["id", "en"]).default("id");
            table.string("currency").default("IDR");
            table.string("thumbnail_key").default("");
            table.string("promo_video_key").default("");
            table
                .enumeration("status", ["draft", "pending_review", "published", "rejected", "archived"])
                .default("draft");
            table
                .enumeration("status_before_archived", ["draft", "pending_review", "published", "rejected"])
                .nullable();
            table.string("rejection_note").length(500).nullable();
            table.json("learnings");
            table.json("requirements");
            table.boolean("featured").default(false);
            table.big_integer("students_count").default(0);
            table.big_integer("rating_count").default(0);
            table.double("rating_avg").default(0);
            table.string("cert_image_key").nullable();
            table.double("cert_name_x").nullable();
            table.double("cert_name_y").nullable();
            table.double("cert_code_x").nullable();
            table.double("cert_code_y").nullable();
            table.double("cert_name_font_size").nullable();
            table.double("cert_code_font_size").nullable();
            table.string("welcome_message").length(1000).default("");
            table.string("congrats_message").length(1000).default("");
            table.timestamps();

            table.index(["mentor_id", "status"]);
            table.index(["category_id", "status"]);
            table.index(["status", "created_at"]);
            table.index(["status", "students_count"]);
        })
        .await
}
