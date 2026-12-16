use laravel::auth::policy;
use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct QuizAttempt {
    pub id: u64,
    pub enrollment_id: u64,
    pub lecture_id: u64,
    pub user_id: u64,
    #[default]
    pub answers: Json<Vec<i64>>,
    #[default]
    pub essay_answers: Json<Vec<String>>,
    #[default]
    pub score: i64,
    #[default]
    pub passed: bool,
    #[default]
    pub status: String,
    pub feedback: Option<String>,
    pub graded_by: Option<u64>,
    pub graded_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct QuizAttemptPolicy;

#[policy]
impl QuizAttemptPolicy {
    pub fn view(user: &User, attempt: &QuizAttempt) -> bool {
        user.id == attempt.user_id || user.role.sebagai_str() == "admin"
    }
}
