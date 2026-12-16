use laravel::auth::policy;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::modules::identitas::models::{Role, User};

/// Thread diskusi satu course (dulu `discussion_threads` dengan balasan tertanam;
/// balasan kini tabel sendiri `discussion_replies`).
#[model]
pub struct Discussion {
    pub id: u64,
    pub body: String,
    pub course_id: u64,
    pub lecture_id: Option<u64>,
    pub user_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct DiscussionPolicy;

#[policy]
impl DiscussionPolicy {
    /// Hapus thread: penulisnya atau admin (mentor pemilik course tidak
    /// punya hak moderasi atas konten orang lain).
    pub fn delete(user: &User, discussion: &Discussion) -> bool {
        user.role == Role::Admin || user.id == discussion.user_id
    }
}

#[factory(Discussion)]
pub struct DiscussionFactory;

impl DiscussionFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Discussion> {
        create!(Discussion {
            body: fake.paragraph(),
            course_id: fake.number(1..1000),
            user_id: fake.number(1..1000),
            ..
        })
    }
}

/// Balasan diskusi, boleh bertingkat lewat `parent_reply_id`.
#[model]
pub struct DiscussionReply {
    pub id: u64,
    pub body: String,
    pub thread_id: u64,
    pub user_id: u64,
    pub parent_reply_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct DiscussionReplyPolicy;

#[policy]
impl DiscussionReplyPolicy {
    /// Hapus balasan: penulisnya atau admin.
    pub fn delete(user: &User, reply: &DiscussionReply) -> bool {
        user.role == Role::Admin || user.id == reply.user_id
    }
}

#[factory(DiscussionReply)]
pub struct DiscussionReplyFactory;

impl DiscussionReplyFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<DiscussionReply> {
        create!(DiscussionReply {
            body: fake.paragraph(),
            thread_id: fake.number(1..1000),
            user_id: fake.number(1..1000),
            ..
        })
    }
}
