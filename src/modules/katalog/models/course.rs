use laravel::auth::policy;
use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Course {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub summary: String,
    pub description: String,
    #[default]
    pub price: i64,
    #[default]
    pub difficulty: String,
    #[default]
    pub language: String,
    #[default]
    pub currency: String,
    #[default]
    pub thumbnail_key: String,
    #[default]
    pub promo_video_key: String,
    #[default]
    pub status: String,
    pub status_before_archived: Option<String>,
    pub rejection_note: Option<String>,
    pub learnings: Json<Vec<String>>,
    pub requirements: Json<Vec<String>>,
    #[default]
    pub featured: bool,
    #[default]
    pub students_count: i64,
    #[default]
    pub rating_count: i64,
    #[default]
    pub rating_avg: f64,
    pub cert_image_key: Option<String>,
    pub cert_name_x: Option<f64>,
    pub cert_name_y: Option<f64>,
    pub cert_code_x: Option<f64>,
    pub cert_code_y: Option<f64>,
    pub cert_name_font_size: Option<f64>,
    pub cert_code_font_size: Option<f64>,
    #[default]
    pub welcome_message: String,
    #[default]
    pub congrats_message: String,
    pub mentor_id: u64,
    pub category_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct CoursePolicy;

#[policy]
impl CoursePolicy {
    pub fn view(user: &User, course: &Course) -> bool {
        user.id == course.mentor_id
    }

    pub fn update(user: &User, course: &Course) -> bool {
        user.id == course.mentor_id
    }

    pub fn delete(user: &User, course: &Course) -> bool {
        user.id == course.mentor_id
    }

    pub fn duplicate(user: &User, course: &Course) -> bool {
        user.id == course.mentor_id
    }
}
