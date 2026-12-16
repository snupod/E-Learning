use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("payments", |table| {
            table.id();
            table
                .foreign_id("user_id")
                .references("users")
                .restrict_on_delete();
            table
                .foreign_id("course_id")
                .references("courses")
                .restrict_on_delete();
            table
                .foreign_id("mentor_id")
                .references("users")
                .restrict_on_delete();
            table.string("order_id").length(120).unique();
            table.big_integer("gross_amount");
            table.string("coupon_code").length(40).nullable();
            table.big_integer("discount_amount").default(0);
            table
                .enumeration("status", ["pending", "settlement", "expire", "cancel", "deny", "refund"])
                .default("pending");
            table.string("snap_token").default("");
            table.string("redirect_url").length(500).default("");
            table.string("payment_type").default("");
            table.json("webhook_payload").nullable();
            table.timestamp("settled_at").nullable();
            table.boolean("fulfillment_pending").default(false);
            table.string("fulfillment_lease").length(64).nullable();
            table.timestamp("fulfillment_lease_until").nullable();
            table.timestamp("last_synced_at").nullable();
            table.timestamps();

            table.index(["user_id", "created_at"]);
            table.index(["status", "created_at"]);
        })
        .await
}
