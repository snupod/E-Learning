use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

/// Ulasan siswa untuk satu course; satu pengguna hanya satu ulasan per course
/// (uning `user_id`+`course_id` di migrasi). Dulu koleksi `ratings`.
#[model]
pub struct Review {
    pub id: u64,
    pub rating: i64,
    #[default]
    pub review: String,
    #[default]
    pub mentor_reply: String,
    pub replied_at: Option<Timestamp>,
    pub course_id: u64,
    pub user_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct ReviewPolicy;

#[policy]
impl ReviewPolicy {
    /// Hapus ulasan: hanya penulisnya (perilaku lama tidak membuka pengecualian admin).
    pub fn delete(user: &User, review: &Review) -> bool {
        user.id == review.user_id
    }
}

#[factory(Review)]
pub struct ReviewFactory;

impl ReviewFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Review> {
        create!(Review {
            rating: fake.number(1..6),
            course_id: fake.number(1..1000),
            user_id: fake.number(1..1000),
            ..
        })
    }
}
