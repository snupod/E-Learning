use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "quizzes")]
pub struct Quiz {
    pub id: u64,
    #[default]
    pub pass_score: i64,
    #[default]
    pub max_attempts: i64,
    #[default]
    pub show_answers: bool,
    pub lecture_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "quiz_questions")]
pub struct QuizQuestion {
    pub id: u64,
    pub prompt: String,
    #[default]
    pub question_type: String,
    pub options: Option<Json<Vec<String>>>,
    pub answer_index: Option<i64>,
    #[default]
    pub order: i64,
    pub quiz_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
