use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, NotifikasiMasuk, PaymentDenganInfo};
use super::super::models::Payment;
use super::pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::Course;

#[derive(Serialize)]
pub struct UserRingkasDto {
    pub id: u64,
    pub name: String,
    pub email: String,
}

#[derive(Serialize)]
pub struct PaymentDto {
    pub id: u64,
    pub user_id: u64,
    pub user: Option<UserRingkasDto>,
    pub course_id: u64,
    pub course_title: Option<String>,
    pub mentor_id: u64,
    pub order_id: String,
    pub gross_amount: i64,
    pub coupon_code: Option<String>,
    pub discount_amount: i64,
    pub status: String,
    pub fulfillment_pending: bool,
    pub snap_token: Option<String>,
    pub redirect_url: Option<String>,
    pub payment_type: Option<String>,
    pub settled_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub invoice_number: Option<String>,
}

fn tak_kosong(teks: &str) -> Option<String> {
    if teks.is_empty() { None } else { Some(teks.to_owned()) }
}

pub(crate) fn payment_dto(item: &PaymentDenganInfo) -> PaymentDto {
    let payment: &Payment = &item.payment;
    PaymentDto {
        id: payment.id,
        user_id: payment.user_id,
        user: match (&item.buyer_name, &item.buyer_email) {
            (Some(name), Some(email)) => Some(UserRingkasDto {
                id: payment.user_id,
                name: name.clone(),
                email: email.clone(),
            }),
            _ => None,
        },
        course_id: payment.course_id,
        course_title: item.course_title.clone(),
        mentor_id: payment.mentor_id,
        order_id: payment.order_id.clone(),
        gross_amount: payment.gross_amount,
        coupon_code: payment.coupon_code.clone().filter(|k| !k.is_empty()),
        discount_amount: payment.discount_amount,
        status: payment.status.clone(),
        fulfillment_pending: payment.status == "settlement" && payment.fulfillment_pending,
        snap_token: tak_kosong(&payment.snap_token),
        redirect_url: tak_kosong(&payment.redirect_url),
        payment_type: tak_kosong(&payment.payment_type),
        settled_at: payment.settled_at,
        created_at: payment.created_at,
        invoice_number: item.invoice_number.clone(),
    }
}

#[derive(Serialize)]
pub struct HasilCheckoutDto {
    pub settled: bool,
    pub order_id: String,
    pub token: Option<String>,
    pub redirect_url: Option<String>,
    pub mock: bool,
    pub gross_amount: i64,
    pub discount_amount: i64,
}

#[derive(Serialize)]
pub struct DaftarPaymentDto {
    pub items: Vec<PaymentDto>,
    pub total: u64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct BuatMasuk {
    #[validate(required, exists(Course::id))]
    pub course_id: u64,
    #[validate(max_length(40))]
    pub coupon_code: Option<String>,
}

#[laravel::query]
pub struct DaftarQuery {
    pub status: Option<String>,
    pub q: Option<String>,
    #[validate(min_value(1))]
    pub page: Option<u64>,
    #[validate(min_value(1), max_value(100))]
    pub limit: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct OrderIdMasuk {
    #[validate(required, min_length(4), max_length(120))]
    pub order_id: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct KursusIdMasuk {
    #[validate(required, exists(Course::id))]
    pub course_id: u64,
}

/// POST /payments/webhook (publik; tanda tangan diverifikasi di actions).
#[laravel::input]
#[validate(anyone)]
pub struct WebhookMasuk {
    #[validate(required, min_length(1))]
    pub order_id: String,
    #[validate(required, min_length(1), max_length(16))]
    pub status_code: String,
    #[validate(required, min_length(1), max_length(24))]
    pub gross_amount: String,
    #[validate(required, min_length(8))]
    pub signature_key: String,
    #[validate(required, min_length(1))]
    pub transaction_status: String,
    pub fraud_status: Option<String>,
    pub payment_type: Option<String>,
}

pub async fn create(
    user: Authenticated<User>,
    Valid(input): Valid<BuatMasuk>,
) -> laravel::Result<Json<HasilCheckoutDto>> {
    let Authenticated(me) = user;
    let hasil = actions::buat_checkout(me.id, input.course_id, input.coupon_code.as_deref())
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(HasilCheckoutDto {
        settled: hasil.settled,
        order_id: hasil.order_id,
        token: hasil.token,
        redirect_url: hasil.redirect_url,
        mock: hasil.mock,
        gross_amount: hasil.gross_amount,
        discount_amount: hasil.discount_amount,
    }))
}

pub async fn mine(
    user: Authenticated<User>,
    Query(saringan): Query<DaftarQuery>,
) -> laravel::Result<Json<DaftarPaymentDto>> {
    let Authenticated(me) = user;
    let (rows, total) =
        actions::daftar_pembayaran_saya(me.id, saringan.status.as_deref(), saringan.page, saringan.limit)
            .await
            .map_err(ke_galat_framework)?;
    Ok(Json(DaftarPaymentDto {
        items: rows.iter().map(payment_dto).collect(),
        total,
    }))
}

/// GET /payments/mentor/earnings.csv (mentor/admin).
pub async fn earnings_csv(user: Authenticated<User>) -> laravel::Result<Response> {
    let Authenticated(me) = user;
    if !pelaku(&me).mentor {
        return Err(ke_galat_framework(Galat::baru(
            JenisGalat::TidakBerizin,
            "Khusus mentor",
        )));
    }
    let csv = actions::ekspor_pendapatan_csv(me.id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Response::new(format!("\u{feff}{csv}"))
        .with_header("content-type", "text/csv; charset=utf-8")
        .with_header("content-disposition", "attachment; filename=\"pendapatan.csv\""))
}

pub async fn sync_order(
    user: Authenticated<User>,
    Valid(input): Valid<OrderIdMasuk>,
) -> laravel::Result<Json<PaymentDto>> {
    let Authenticated(me) = user;
    let item = actions::sinkronkan_order(&input.order_id, me.id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(payment_dto(&item)))
}

pub async fn sync_course(
    user: Authenticated<User>,
    Valid(input): Valid<KursusIdMasuk>,
) -> laravel::Result<Json<Vec<PaymentDto>>> {
    let Authenticated(me) = user;
    let rows = actions::sinkronkan_kursus(me.id, input.course_id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(rows.iter().map(payment_dto).collect()))
}

pub async fn webhook(Valid(input): Valid<WebhookMasuk>) -> laravel::Result<Json<actions::HasilWebhook>> {
    let hasil = actions::tangani_webhook(&NotifikasiMasuk {
        order_id: input.order_id,
        status_code: input.status_code,
        gross_amount: input.gross_amount,
        signature_key: input.signature_key,
        transaction_status: input.transaction_status,
        fraud_status: input.fraud_status,
        payment_type: input.payment_type,
    })
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(hasil))
}

pub async fn dev_settle(
    user: Authenticated<User>,
    Valid(input): Valid<OrderIdMasuk>,
) -> laravel::Result<Json<PaymentDto>> {
    let Authenticated(me) = user;
    let item = actions::selesaikan_manual(&input.order_id, me.id)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(payment_dto(&item)))
}

pub async fn admin_list(
    user: Authenticated<User>,
    Query(saringan): Query<DaftarQuery>,
) -> laravel::Result<Json<DaftarPaymentDto>> {
    let Authenticated(me) = user;
    let (rows, total) = actions::daftar_pembayaran_admin(
        &pelaku(&me),
        saringan.status.as_deref(),
        saringan.q.as_deref(),
        saringan.page,
        saringan.limit,
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(DaftarPaymentDto {
        items: rows.iter().map(payment_dto).collect(),
        total,
    }))
}
