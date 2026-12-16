use laravel::auth::policy;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Payout {
    pub id: u64,
    pub mentor_id: u64,
    pub amount: i64,
    #[default]
    pub status: String,
    pub bank_info: String,
    #[default]
    pub admin_note: String,
    pub processed_by: Option<u64>,
    pub processed_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct PayoutPolicy;

#[policy]
impl PayoutPolicy {
    pub fn manage(user: &User, _payout: &Payout) -> bool {
        user.role.sebagai_str() == "admin"
    }
}
