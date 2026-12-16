use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct AssignmentQuestion {
    pub id: u64,
    pub assignment_id: u64,
    pub prompt: String,
    pub options: Option<Json<Vec<String>>>,
    pub correct_index: Option<i64>,
    #[default]
    pub is_multi: bool,
    pub correct_indexes: Option<Json<Vec<i64>>>,
    #[default]
    pub order: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
