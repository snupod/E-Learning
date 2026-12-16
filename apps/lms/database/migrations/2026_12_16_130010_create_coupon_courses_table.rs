use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("coupon_courses", |table| {
            table.id();
            table.foreign_id("coupon_id").constrained().cascade_on_delete();
            table.foreign_id("course_id").constrained().cascade_on_delete();
            table.timestamps();

            table.unique(["coupon_id", "course_id"]);
        })
        .await
}
