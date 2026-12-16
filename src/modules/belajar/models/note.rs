use laravel::auth::policy;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Note {
    pub id: u64,
    pub user_id: u64,
    pub course_id: u64,
    pub lecture_id: u64,
    pub body: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct NotePolicy;

#[policy]
impl NotePolicy {
    pub fn view(user: &User, note: &Note) -> bool {
        user.id == note.user_id
    }

    pub fn update(user: &User, note: &Note) -> bool {
        user.id == note.user_id
    }

    pub fn delete(user: &User, note: &Note) -> bool {
        user.id == note.user_id
    }
}
