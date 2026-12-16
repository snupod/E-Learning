use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, PayoutBaru, PayoutDenganMentor};
use super::super::models::Payout;
use super::pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct PayoutDto {
    pub id: u64,
    pub mentor_id: u64,
    pub amount: i64,
    pub status: String,
    pub bank_info: String,
    pub admin_note: Option<String>,
    pub processed_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub mentor_name: Option<String>,
}

pub(crate) fn payout_dto(item: &PayoutDenganMentor) -> PayoutDto {
    let payout: &Payout = &item.payout;
    PayoutDto {
        id: payout.id,
        mentor_id: payout.mentor_id,
        amount: payout.amount,
        status: payout.status.clone(),
        bank_info: payout.bank_info.clone(),
        admin_note: if payout.admin_note.is_empty() {
            None
        } else {
            Some(payout.admin_note.clone())
        },
        processed_at: payout.processed_at,
        created_at: payout.created_at,
        mentor_name: item.mentor_name.clone(),
    }
}

#[derive(Serialize)]
pub struct DaftarPayoutDto {
    pub items: Vec<PayoutDto>,
    pub total: u64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct PayoutMasuk {
    #[validate(required, exists(User::id))]
    pub mentor_id: u64,
    #[validate(required, min_value(1))]
    pub amount: i64,
    #[validate(required, min_length(5), max_length(200))]
    pub bank_info: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TolakMasuk {
    #[validate(required, min_length(5), max_length(300))]
    pub note: String,
}

#[laravel::query]
pub struct PayoutQuery {
    pub status: Option<String>,
    #[validate(min_value(1))]
    pub page: Option<u64>,
    #[validate(min_value(1), max_value(100))]
    pub limit: Option<u64>,
}

/// POST /admin/payouts (admin mencatat pencairan langsung paid).
pub async fn create(user: Authenticated<User>, Valid(input): Valid<PayoutMasuk>) -> laravel::Result<Json<PayoutDto>> {
    let Authenticated(me) = user;
    let item = actions::buat_payout_admin(
        &pelaku(&me),
        &PayoutBaru {
            mentor_id: input.mentor_id,
            amount: input.amount,
            bank_info: input.bank_info,
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(payout_dto(&item)))
}

pub async fn list(
    user: Authenticated<User>,
    Query(saringan): Query<PayoutQuery>,
) -> laravel::Result<Json<DaftarPayoutDto>> {
    let Authenticated(me) = user;
    let (rows, total) =
        actions::daftar_payout_admin(&pelaku(&me), saringan.status.as_deref(), saringan.page, saringan.limit)
            .await
            .map_err(ke_galat_framework)?;
    Ok(Json(DaftarPayoutDto {
        items: rows.iter().map(payout_dto).collect(),
        total,
    }))
}

/// GET /admin/payouts/export (CSV).
pub async fn export(user: Authenticated<User>, Query(saringan): Query<PayoutQuery>) -> laravel::Result<Response> {
    let Authenticated(me) = user;
    let csv = actions::ekspor_payout_csv(&pelaku(&me), saringan.status.as_deref())
        .await
        .map_err(ke_galat_framework)?;
    Ok(Response::new(format!("\u{feff}{csv}"))
        .with_header("content-type", "text/csv; charset=utf-8")
        .with_header("content-disposition", "attachment; filename=\"payouts.csv\""))
}

/// POST /admin/payouts/{id}/pay
pub async fn pay(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<PayoutDto>> {
    let Authenticated(me) = user;
    let item = actions::bayar_payout(&pelaku(&me), id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(payout_dto(&item)))
}

/// POST /admin/payouts/{id}/reject
pub async fn reject(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<TolakMasuk>,
) -> laravel::Result<Json<PayoutDto>> {
    let Authenticated(me) = user;
    let item = actions::tolak_payout(&pelaku(&me), id, &input.note)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(payout_dto(&item)))
}
