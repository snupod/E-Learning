use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("audit_logs", |table| {
            table.id();
            table.big_integer("actor_id").unsigned().nullable().index();
            table.string("actor_role").default("");
            table.string("action");
            table.string("target_type").nullable();
            table.string("target_id").nullable();
            table.json("meta").default("{}");
            table.timestamp("created_at");

            table.index(["created_at"]);
            table.index(["target_type", "target_id", "created_at"]);
            table.index(["actor_id", "created_at"]);
            table.index(["action", "created_at"]);
        })
        .await
}
