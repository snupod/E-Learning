use laravel::auth::policy;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Enrollment {
    pub id: u64,
    pub user_id: u64,
    pub course_id: u64,
    #[default]
    pub source: String,
    #[default]
    pub progress_percent: i64,
    pub last_lecture_id: Option<u64>,
    pub completed_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct EnrollmentPolicy;

#[policy]
impl EnrollmentPolicy {
    pub fn view(user: &User, enrollment: &Enrollment) -> bool {
        user.id == enrollment.user_id || user.role.sebagai_str() == "admin"
    }

    pub fn update(user: &User, enrollment: &Enrollment) -> bool {
        user.id == enrollment.user_id || user.role.sebagai_str() == "admin"
    }

    pub fn delete(user: &User, enrollment: &Enrollment) -> bool {
        user.id == enrollment.user_id
    }
}
