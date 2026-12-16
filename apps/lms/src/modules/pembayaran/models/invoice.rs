use laravel::auth::policy;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Invoice {
    pub id: u64,
    pub order_id: String,
    pub number: String,
    pub user_id: u64,
    pub buyer_name: String,
    pub buyer_email: String,
    pub item_title: String,
    pub amount: i64,
    #[default]
    pub discount_amount: i64,
    pub payment_type: String,
    pub paid_at: Timestamp,
    #[default]
    pub mock: bool,
    pub emailed_at: Option<Timestamp>,
    pub email_retry_at: Timestamp,
    pub email_lease: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct InvoicePolicy;

#[policy]
impl InvoicePolicy {
    pub fn view(user: &User, invoice: &Invoice) -> bool {
        user.id == invoice.user_id || user.role.sebagai_str() == "admin"
    }
}
