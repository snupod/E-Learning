use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

/// Pesan masuk dari form kontak publik.
#[model]
pub struct ContactMessage {
    pub id: u64,
    pub name: String,
    pub email: String,
    #[default]
    pub organization: String,
    pub topic: String,
    pub message: String,
    #[default]
    pub handled: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(ContactMessage)]
pub struct ContactMessageFactory;

impl ContactMessageFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<ContactMessage> {
        create!(ContactMessage {
            name: fake.name(),
            email: fake.unique().email(),
            organization: fake.word(),
            topic: fake.word(),
            message: fake.paragraph(),
        })
    }
}
