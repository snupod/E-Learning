use laravel::auth::policy;
use laravel::model::model;
use laravel::time::Timestamp;

use crate::modules::identitas::models::User;

#[model]
pub struct Coupon {
    pub id: u64,
    pub code: String,
    pub discount_type: String,
    pub discount_value: i64,
    #[default]
    pub max_uses: i64,
    #[default]
    pub used_count: i64,
    pub valid_until: Option<Timestamp>,
    #[default]
    pub is_active: bool,
    pub mentor_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

/// Baris cakupan kupon ke kursus. Cakupan kosong berarti semua kursus milik
/// mentor pemilik kupon (perilaku lama).
#[model(table = "coupon_courses")]
pub struct CouponCourse {
    pub id: u64,
    pub coupon_id: u64,
    pub course_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct CouponPolicy;

#[policy]
impl CouponPolicy {
    pub fn update(user: &User, coupon: &Coupon) -> bool {
        user.id == coupon.mentor_id
    }

    pub fn delete(user: &User, coupon: &Coupon) -> bool {
        user.id == coupon.mentor_id
    }
}
