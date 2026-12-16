use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("coupons", |table| {
            table.id();
            table.string("code").length(40).unique();
            table.enumeration("discount_type", ["percent", "fixed"]);
            table.big_integer("discount_value");
            table.big_integer("max_uses").default(0);
            table.big_integer("used_count").default(0);
            table.timestamp("valid_until").nullable();
            table.boolean("is_active").default(true);
            table.foreign_id("mentor_id").references("users").restrict_on_delete();
            table.timestamps();

            table.index("mentor_id");
        })
        .await
}
