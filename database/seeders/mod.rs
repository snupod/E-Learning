use laravel::db::seeder;
use laravel::model::create;

use crate::modules::identitas::models::User;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    crate::modules::identitas::seeder::jalan().await?;
    crate::modules::katalog::seeder::katalog().await?;

    // User test bawaan; factory model identitas mendukung field yang sama.
    // first_or_create supaya db:seed aman dijalankan ulang.
    User::first_or_create(
        User::email.eq("test@example.com"),
        create!(User {
            name: "Test User",
            email: "test@example.com",
            email_verified_at: laravel::now(),
            password: "password",
        }),
    )
    .await?;

    Ok(())
}
