//! Handler halaman Inertia modul pembayaran: tipis di atas actions existing.
//! Belum terdaftar — integrator mendaftarkan `routes_halaman` ke grup web
//! (lihat CATATAN/2026-12-16-web-pembayaran-ai.md).

use laravel::auth::Authenticate;
use laravel::inertia::{self, Page};
use laravel::prelude::*;
use laravel::routing::Router;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions;
use super::super::domain::hitung_fee;
use super::payments::{PaymentDto, payment_dto};
use super::payouts::{PayoutDto, PayoutMasuk, PayoutQuery, TolakMasuk, payout_dto};
use super::pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::http::middleware::{PeranMinimum, require_role};
use crate::kernel::galat::{Galat, JenisGalat};
use crate::modules::identitas::models::User;

#[laravel::query]
pub struct HalamanQuery {
    pub status: Option<String>,
    pub q: Option<String>,
    #[validate(min_value(1))]
    pub page: Option<u64>,
    #[validate(min_value(1), max_value(100))]
    pub limit: Option<u64>,
}

#[laravel::query]
pub struct SelesaiQuery {
    pub order_id: Option<String>,
    pub transaction_status: Option<String>,
    /// Alias yang kadang dipakai gateway pada redirect kembali.
    pub status: Option<String>,
}

#[derive(Serialize)]
pub struct SelesaiProps {
    #[serde(rename = "orderId")]
    pub order_id: Option<String>,
    pub status: String,
    #[serde(rename = "transactionStatus")]
    pub transaction_status: Option<String>,
    pub payment: Option<PaymentDto>,
}

/// GET /payment/finish — halaman hasil Midtrans (paritas lama: publik).
/// Guard wajar: tanpa login hanya status dari query redirect yang ditampilkan
/// (data yang dibawa URLcallback itu sendiri); detail pembayaran hanya
/// dimuat bila pengguna masuk dan order miliknya (sync lewat actions).
pub async fn payment_finish(Query(query): Query<SelesaiQuery>, request: Request) -> laravel::Result<Page> {
    let user: Option<User> = request.user().await?;
    let transaction_status = query.transaction_status.clone().or_else(|| query.status.clone());
    let mut payment: Option<PaymentDto> = None;
    if let (Some(user), Some(order_id)) = (&user, &query.order_id)
        && !order_id.trim().is_empty()
        && let Ok(item) = actions::sinkronkan_order(order_id, user.id).await
    {
        payment = Some(payment_dto(&item));
    }
    let status = payment
        .as_ref()
        .map(|p| p.status.clone())
        .or_else(|| transaction_status.clone())
        .unwrap_or_else(|| "pending".to_owned());
    Ok(inertia::render(
        "Pembayaran/PaymentFinish",
        SelesaiProps {
            order_id: query.order_id,
            status,
            transaction_status,
            payment,
        },
    ))
}

#[derive(Serialize)]
pub struct PendapatanBaris {
    pub id: u64,
    #[serde(rename = "transactionId")]
    pub transaction_id: u64,
    pub gross: i64,
    pub fee: i64,
    pub net: i64,
    #[serde(rename = "settledAt")]
    pub settled_at: Option<Timestamp>,
    #[serde(rename = "createdAt")]
    pub created_at: Timestamp,
}

#[derive(Serialize)]
pub struct PendapatanProps {
    pub items: Vec<PendapatanBaris>,
    #[serde(rename = "totalGross")]
    pub total_gross: i64,
    #[serde(rename = "totalFee")]
    pub total_fee: i64,
    #[serde(rename = "totalNet")]
    pub total_net: i64,
}

/// GET /mentor/pendapatan (mentor/admin): ringkasan ledger + tautan CSV
/// ke endpoint existing `GET /api/payments/mentor/earnings.csv`.
pub async fn mentor_pendapatan(Authenticated(me): Authenticated<User>) -> laravel::Result<Page> {
    if !pelaku(&me).mentor {
        return Err(ke_galat_framework(Galat::baru(
            JenisGalat::TidakBerizin,
            "Khusus mentor",
        )));
    }
    let data = actions::daftar_pendapatan_mentor(me.id)
        .await
        .map_err(ke_galat_framework)?;
    let items = data
        .items
        .iter()
        .map(|row| PendapatanBaris {
            id: row.id,
            transaction_id: row.transaction_id,
            gross: row.gross,
            fee: hitung_fee(row.gross, row.platform_fee_percent),
            net: row.net,
            settled_at: row.settled_at,
            created_at: row.created_at,
        })
        .collect();
    Ok(inertia::render(
        "Mentor/Pendapatan",
        PendapatanProps {
            total_fee: data.total_gross - data.total_net,
            total_gross: data.total_gross,
            total_net: data.total_net,
            items,
        },
    ))
}

#[derive(Serialize)]
pub struct AdminPembayaranProps {
    pub payments: Vec<PaymentDto>,
    pub total: u64,
    pub status: Option<String>,
    pub q: Option<String>,
    pub page: u64,
    pub limit: u64,
    /// Agregat seluruh pembayaran lunas (bukan hanya halaman ini).
    pub pendapatan: actions::AgregatPendapatan,
}

/// GET /admin/pembayaran (admin ditegakkan di actions): daftar + filter.
pub async fn admin_pembayaran(
    Authenticated(me): Authenticated<User>,
    Query(query): Query<HalamanQuery>,
) -> laravel::Result<Page> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(100).clamp(1, 100);
    let (rows, total) = actions::daftar_pembayaran_admin(
        &pelaku(&me),
        query.status.as_deref(),
        query.q.as_deref(),
        Some(page),
        Some(limit),
    )
    .await
    .map_err(ke_galat_framework)?;
    let pendapatan = actions::agregat_pendapatan().await.map_err(ke_galat_framework)?;
    Ok(inertia::render(
        "Admin/Pembayaran",
        AdminPembayaranProps {
            payments: rows.iter().map(payment_dto).collect(),
            total,
            status: query.status,
            q: query.q,
            page,
            limit,
            pendapatan,
        },
    ))
}

#[derive(Serialize)]
pub struct AdminPayoutProps {
    pub payouts: Vec<PayoutDto>,
    pub total: u64,
    pub status: Option<String>,
    pub page: u64,
    pub limit: u64,
}

/// GET /admin/payout (admin ditegakkan di actions).
pub async fn admin_payout(
    Authenticated(me): Authenticated<User>,
    Query(query): Query<PayoutQuery>,
) -> laravel::Result<Page> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(50).clamp(1, 100);
    let (rows, total) = actions::daftar_payout_admin(&pelaku(&me), query.status.as_deref(), Some(page), Some(limit))
        .await
        .map_err(ke_galat_framework)?;
    Ok(inertia::render(
        "Admin/Payout",
        AdminPayoutProps {
            payouts: rows.iter().map(payout_dto).collect(),
            total,
            status: query.status,
            page,
            limit,
        },
    ))
}

fn kembali_payout(hasil: Result<impl Sized, Galat>, sukses: &str) -> Redirect {
    match hasil {
        Ok(_) => Redirect::to("/admin/payout").with("success", sukses),
        Err(galat) => Redirect::to("/admin/payout").with("error", galat.pesan),
    }
}

/// POST /admin/payout — catat payout manual (langsung paid) oleh admin.
pub async fn payout_buat(
    Authenticated(me): Authenticated<User>,
    Valid(input): Valid<PayoutMasuk>,
) -> laravel::Result<Redirect> {
    let hasil = actions::buat_payout_admin(
        &pelaku(&me),
        &actions::PayoutBaru {
            mentor_id: input.mentor_id,
            amount: input.amount,
            bank_info: input.bank_info,
        },
    )
    .await;
    Ok(kembali_payout(hasil, "Payout manual tercatat sebagai sudah dibayar."))
}

/// POST /admin/payout/{id}/pay.
pub async fn payout_pay(Authenticated(me): Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Redirect> {
    let hasil = actions::bayar_payout(&pelaku(&me), id).await;
    Ok(kembali_payout(hasil, "Payout ditandai sudah dibayar."))
}

/// POST /admin/payout/{id}/reject.
pub async fn payout_reject(
    Authenticated(me): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<TolakMasuk>,
) -> laravel::Result<Redirect> {
    let hasil = actions::tolak_payout(&pelaku(&me), id, &input.note).await;
    Ok(kembali_payout(hasil, "Payout ditolak."))
}

/// Rute halaman Inertia pembayaran. Integrator mendaftarkan fungsi ini ke
/// grup web; rute API existing tetap di `routes::routes` grup api.
pub fn routes_halaman(route: &mut Router) {
    // Publik seperti UI lama: guard di dalam handler (detail hanya pemilik).
    route.get("/payment/finish", payment_finish);

    route.middleware(Authenticate).group(|route| {
        route
            .get("/mentor/pendapatan", mentor_pendapatan)
            .middleware(require_role(PeranMinimum::Mentor));
        route.middleware(require_role(PeranMinimum::Admin)).group(|route| {
            route.get("/admin/pembayaran", admin_pembayaran);
            route.get("/admin/payout", admin_payout);
            route.post("/admin/payout", payout_buat);
            route.post("/admin/payout/{id}/pay", payout_pay);
            route.post("/admin/payout/{id}/reject", payout_reject);
        });
    });
}
