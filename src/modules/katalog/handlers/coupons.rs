use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::Sometimes;
use serde::Serialize;

use super::super::actions::{self, KuponDenganCakupan};
use super::super::domain::JenisDiskon;
use super::super::handlers::{pelaku, pelaku_admin};
use super::super::models::{Coupon, CouponPolicy};
use super::pastikan_kepemilikan_kupon;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct KuponDto {
    pub id: u64,
    pub code: String,
    pub mentor_id: u64,
    pub course_ids: Vec<u64>,
    pub discount_type: String,
    pub discount_value: i64,
    pub max_uses: i64,
    pub used_count: i64,
    pub valid_until: Option<Timestamp>,
    pub is_active: bool,
    pub created_at: Timestamp,
}

impl From<&KuponDenganCakupan> for KuponDto {
    fn from(k: &KuponDenganCakupan) -> Self {
        let c: &Coupon = &k.kupon;
        KuponDto {
            id: c.id,
            code: c.code.clone(),
            mentor_id: c.mentor_id,
            course_ids: k.course_ids.clone(),
            discount_type: c.discount_type.clone(),
            discount_value: c.discount_value,
            max_uses: c.max_uses,
            used_count: c.used_count,
            valid_until: c.valid_until,
            is_active: c.is_active,
            created_at: c.created_at,
        }
    }
}

#[laravel::query]
pub struct LimitQuery {
    pub limit: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanKupon {
    #[validate(required, min_length(3), max_length(40), regex(r"\A[A-Za-z0-9-]+\z"))]
    pub code: String,
    pub mentor_id: Option<u64>,
    #[serde(default)]
    pub course_ids: Vec<u64>,
    #[validate(required, one_of(["percent", "fixed"]))]
    pub discount_type: String,
    #[validate(required, min_value(1))]
    pub discount_value: i64,
    #[serde(default)]
    #[validate(min_value(0))]
    pub max_uses: Option<i64>,
    pub valid_until: Option<Timestamp>,
    pub is_active: Option<bool>,
}

fn kupon_baru(input: &SimpanKupon) -> actions::KuponBaru {
    actions::KuponBaru {
        code: input.code.clone(),
        course_ids: input.course_ids.clone(),
        jenis: JenisDiskon::dari_str(&input.discount_type).unwrap_or(JenisDiskon::Fixed),
        nilai: input.discount_value,
        max_uses: input.max_uses.unwrap_or(0),
        valid_until: input.valid_until,
        is_active: input.is_active.unwrap_or(true),
    }
}

pub async fn mentor_store(
    user: Authenticated<User>,
    Valid(input): Valid<SimpanKupon>,
) -> laravel::Result<Json<KuponDto>> {
    let Authenticated(me) = user;
    let kupon = actions::buat_kupon(me.id, kupon_baru(&input))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(KuponDto::from(&kupon)))
}

pub async fn admin_store(
    user: Authenticated<User>,
    Valid(input): Valid<SimpanKupon>,
) -> laravel::Result<Json<KuponDto>> {
    let Authenticated(me) = user;
    let mentor_id = input.mentor_id.unwrap_or(me.id);
    let kupon = actions::buat_kupon(mentor_id, kupon_baru(&input))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(KuponDto::from(&kupon)))
}

pub async fn mentor_index(
    user: Authenticated<User>,
    Query(saringan): Query<LimitQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    let (rows, total) = actions::daftar_kupon(Some(me.id), saringan.limit.unwrap_or(50))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": rows.iter().map(KuponDto::from).collect::<Vec<_>>(),
        "total": total,
    })))
}

pub async fn admin_index(
    _user: Authenticated<User>,
    Query(saringan): Query<LimitQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    let (rows, total) = actions::daftar_kupon(None, saringan.limit.unwrap_or(50))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({
        "items": rows.iter().map(KuponDto::from).collect::<Vec<_>>(),
        "total": total,
    })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahKupon {
    #[validate(min_value(1))]
    pub discount_value: Sometimes<i64>,
    #[validate(min_value(0))]
    pub max_uses: Sometimes<i64>,
    pub valid_until: Sometimes<Option<Timestamp>>,
    pub is_active: Sometimes<bool>,
    pub course_ids: Sometimes<Vec<u64>>,
}

fn kupon_tambal(input: &UbahKupon) -> actions::KuponTambal {
    actions::KuponTambal {
        nilai: input.discount_value.present().copied(),
        max_uses: input.max_uses.present().copied(),
        valid_until: if input.valid_until.is_missing() {
            None
        } else {
            Some(input.valid_until.present().copied().flatten())
        },
        is_active: input.is_active.present().copied(),
        course_ids: input.course_ids.present().cloned(),
    }
}

pub async fn mentor_update(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UbahKupon>,
) -> laravel::Result<Json<KuponDto>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_kupon(&me, id, CouponPolicy::update).await?;
    let kupon = actions::ubah_kupon(id, &pelaku(&me), kupon_tambal(&input))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(KuponDto::from(&kupon)))
}

pub async fn admin_update(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UbahKupon>,
) -> laravel::Result<Json<KuponDto>> {
    let Authenticated(me) = user;
    let kupon = actions::ubah_kupon(id, &pelaku_admin(&me), kupon_tambal(&input))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(KuponDto::from(&kupon)))
}

pub async fn mentor_destroy(
    user: Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_kupon(&me, id, CouponPolicy::delete).await?;
    actions::hapus_kupon(id, &pelaku(&me))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn admin_destroy(
    user: Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    actions::hapus_kupon(id, &pelaku_admin(&me))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}
