use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

/// Halaman publik berslug (pengganti collection lama `site_pages`).
#[model]
pub struct Page {
    pub id: u64,
    pub slug: String,
    #[default]
    pub title: String,
    pub content: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(Page)]
pub struct PageFactory;

impl PageFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Page> {
        create!(Page {
            slug: fake.unique().word(),
            title: fake.sentence(),
            content: fake.paragraph(),
        })
    }
}
