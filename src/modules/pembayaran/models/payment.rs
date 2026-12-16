use laravel::auth::policy;
use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Payment {
    pub id: u64,
    pub user_id: u64,
    pub course_id: u64,
    pub mentor_id: u64,
    pub order_id: String,
    pub gross_amount: i64,
    pub coupon_code: Option<String>,
    #[default]
    pub discount_amount: i64,
    #[default]
    pub status: String,
    #[default]
    pub snap_token: String,
    #[default]
    pub redirect_url: String,
    #[default]
    pub payment_type: String,
    pub webhook_payload: Option<Json<serde_json::Value>>,
    pub settled_at: Option<Timestamp>,
    #[default]
    pub fulfillment_pending: bool,
    pub fulfillment_lease: Option<String>,
    pub fulfillment_lease_until: Option<Timestamp>,
    pub last_synced_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct PaymentPolicy;

#[policy]
impl PaymentPolicy {
    pub fn view(user: &User, payment: &Payment) -> bool {
        user.id == payment.user_id || user.role.sebagai_str() == "admin"
    }
}
