use laravel::auth::policy;
use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

/// Jawaban MCQ tersimpan sebagai JSON: angka (soal tunggal) atau array angka (soal multi).
#[model]
pub struct AssignmentSubmission {
    pub id: u64,
    pub assignment_id: u64,
    pub course_id: u64,
    pub student_id: u64,
    pub text: String,
    pub file_key: Option<String>,
    pub file_name: Option<String>,
    #[default]
    pub answers: Json<Vec<serde_json::Value>>,
    #[default]
    pub status: String,
    pub score: Option<i64>,
    #[default]
    pub attempts_used: i64,
    #[default]
    pub passed: bool,
    #[default]
    pub correct_count: i64,
    #[default]
    pub total_questions: i64,
    #[default]
    pub feedback: String,
    pub graded_by: Option<u64>,
    pub graded_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct AssignmentSubmissionPolicy;

#[policy]
impl AssignmentSubmissionPolicy {
    pub fn view(user: &User, submission: &AssignmentSubmission) -> bool {
        user.id == submission.student_id || user.role.sebagai_str() == "admin"
    }
}
