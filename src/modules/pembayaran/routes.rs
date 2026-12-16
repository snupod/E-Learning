//! Rute HTTP modul pembayaran. Belum terdaftar ke grup api — integrasi
//! mendaftarkan `routes` ini (lihat CATATAN modul pembayaran). Guard
//! peran mentor/admin ditegakkan di handler/actions.

use laravel::auth::Authenticate;
use laravel::routing::Router;

use crate::http::middleware::{PeranMinimum, require_role};

use super::handlers::{invoices, payments, payouts};

pub fn routes(route: &mut Router) {
    route.middleware(Authenticate).group(|route| {
        // Pembayaran kursus
        route.post("/payments/create", payments::create);
        route.get("/payments/me", payments::mine);
        route
            .get("/payments/mentor/earnings.csv", payments::earnings_csv)
            .middleware(require_role(PeranMinimum::Mentor));
        route.post("/payments/sync-order", payments::sync_order);
        route.post("/payments/sync-course", payments::sync_course);
        route.post("/payments/dev-settle", payments::dev_settle);

        // Admin pembayaran
        route
            .get("/admin/payments", payments::admin_list)
            .middleware(require_role(PeranMinimum::Admin));

        // Invoice PDF (pemilik/admin)
        route.get("/invoices/{order_id}/pdf", invoices::pdf);

        // Payout admin
        route.middleware(require_role(PeranMinimum::Admin)).group(|route| {
            route.post("/admin/payouts", payouts::create);
            route.get("/admin/payouts", payouts::list);
            route.get("/admin/payouts/export", payouts::export);
            route.post("/admin/payouts/{id}/pay", payouts::pay);
            route.post("/admin/payouts/{id}/reject", payouts::reject);
        });
    });

    // Publik: webhook gateway (tanda tangan diverifikasi di actions)
    route.post("/payments/webhook", payments::webhook);
}
