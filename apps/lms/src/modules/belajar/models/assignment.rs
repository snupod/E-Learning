use laravel::auth::policy;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Assignment {
    pub id: u64,
    pub course_id: u64,
    pub mentor_id: u64,
    pub sub_section_id: Option<u64>,
    pub section_id: Option<u64>,
    #[default]
    pub order: i64,
    pub title: String,
    pub instructions: String,
    #[column("type")]
    #[default]
    pub assignment_type: String,
    #[default]
    pub is_preview: bool,
    pub due_at: Option<Timestamp>,
    #[default]
    pub max_score: i64,
    #[default]
    pub pass_score: i64,
    #[default]
    pub max_attempts: i64,
    #[default]
    pub show_answers: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct AssignmentPolicy;

#[policy]
impl AssignmentPolicy {
    pub fn view(user: &User, assignment: &Assignment) -> bool {
        user.id == assignment.mentor_id || user.role.sebagai_str() == "admin"
    }

    pub fn update(user: &User, assignment: &Assignment) -> bool {
        user.id == assignment.mentor_id || user.role.sebagai_str() == "admin"
    }

    pub fn delete(user: &User, assignment: &Assignment) -> bool {
        user.id == assignment.mentor_id || user.role.sebagai_str() == "admin"
    }
}
