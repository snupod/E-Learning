use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

/// Pengumuman pemilik course untuk peserta course ini.
#[model]
pub struct Announcement {
    pub id: u64,
    pub title: String,
    pub body: String,
    pub course_id: u64,
    pub author_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct AnnouncementPolicy;

#[policy]
impl AnnouncementPolicy {
    /// Ubah/hapus pengumuman: penulisnya.
    pub fn update(user: &User, announcement: &Announcement) -> bool {
        user.id == announcement.author_id
    }

    pub fn delete(user: &User, announcement: &Announcement) -> bool {
        user.id == announcement.author_id
    }
}

#[factory(Announcement)]
pub struct AnnouncementFactory;

impl AnnouncementFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Announcement> {
        create!(Announcement {
            title: fake.sentence(),
            body: fake.paragraph(),
            course_id: fake.number(1..1000),
            author_id: fake.number(1..1000),
            ..
        })
    }
}
