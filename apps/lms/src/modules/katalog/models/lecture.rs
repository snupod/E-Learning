use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct Lecture {
    pub id: u64,
    pub title: String,
    #[column("type")]
    pub lecture_type: String,
    pub content_body: Option<String>,
    #[default]
    pub video_key: String,
    #[default]
    pub material_key: String,
    pub material_name: Option<String>,
    #[default]
    pub material_downloadable: bool,
    #[default]
    pub duration_sec: i64,
    #[default]
    pub is_preview: bool,
    #[default]
    pub order: i64,
    pub course_id: u64,
    pub section_id: u64,
    pub sub_section_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
