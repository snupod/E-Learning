use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Article {
    pub id: u64,
    pub title: String,
    pub slug: String,
    #[default]
    pub excerpt: String,
    pub content: String,
    pub cover_url: Option<String>,
    #[default]
    pub status: String,
    pub published_at: Option<Timestamp>,
    pub author_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct ArticlePolicy;

#[policy]
impl ArticlePolicy {
    pub fn update(user: &User, article: &Article) -> bool {
        article.author_id == Some(user.id)
    }

    pub fn delete(user: &User, article: &Article) -> bool {
        article.author_id == Some(user.id)
    }
}

#[factory(Article)]
pub struct ArticleFactory;

impl ArticleFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Article> {
        create!(Article {
            title: fake.sentence(),
            slug: fake.unique().slug(),
            content: fake.paragraph(),
        })
    }
}
