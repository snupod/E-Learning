use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "lecture_progress")]
pub struct LectureProgress {
    pub id: u64,
    pub enrollment_id: u64,
    pub lecture_id: u64,
    pub course_id: u64,
    #[default]
    pub completed: bool,
    #[default]
    pub position_sec: i64,
    pub video_started_at: Option<Timestamp>,
    #[default]
    pub video_finished: bool,
    pub last_watched_at: Option<Timestamp>,
    pub completed_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
