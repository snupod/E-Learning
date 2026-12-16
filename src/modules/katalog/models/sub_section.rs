use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "sub_sections")]
pub struct SubSection {
    pub id: u64,
    pub title: String,
    #[default]
    pub order: i64,
    pub course_id: u64,
    pub section_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
