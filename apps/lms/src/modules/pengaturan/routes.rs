//! Rute HTTP modul pengaturan.
//!
//! Belum didaftarkan ke grup rute mana pun (`src/routes/*`): pendaftaran dan
//! penyesuaian grup (prefix API/web) adalah kebutuhan integrasi yang dicatat
//! di `CATATAN/2026-12-16-pengaturan.md`. Grup admin di sini hanya mensyaratkan
//! pengguna masuk; peran admin menunggu modul identitas.
//!
//! Padanan rute lama: `GET pages/:slug`, `GET admin/pages`, `PATCH admin/pages/:slug`,
//! `GET admin/audit-logs`, `POST contact` (throttle), `GET health`.

use laravel::auth::Authenticate;
use laravel::config::Env;
use laravel::http::middleware::Throttle;
use laravel::routing::Router;

use crate::http::middleware::{PeranMinimum, require_role};

use super::handlers;

/// Batas throttle kontak per menit dari `THROTTLE_CONTACT_LIMIT` (bawaan lama 3).
///
/// Dibaca saat registrasi rute (sebelum context config aplikasi ada), jadi
/// belum bisa lewat section config; `Env::from_process` membaca process +
/// `.env`. Lihat CATATAN/2026-12-16-config-section.md (residu).
fn batas_kontak() -> u32 {
    Env::from_process()
        .get::<String>("THROTTLE_CONTACT_LIMIT")
        .and_then(|nilai| nilai.trim().parse::<u32>().ok())
        .filter(|batas| *batas > 0)
        .unwrap_or(3)
}

/// Rute modul ini (lokal, belum terdaftar ke aplikasi).
pub fn routes(route: &mut Router) {
    route.get("/pages/{slug}", handlers::halaman::show);
    route
        .post("/contact", handlers::kontak::store)
        .middleware(Throttle::per_minute(batas_kontak()));
    route.get("/health", handlers::health::index);

    route
        .prefix("/admin")
        .middleware((Authenticate, require_role(PeranMinimum::Admin)))
        .group(|route| {
            route.get("/pages", handlers::halaman::admin_index);
            route.patch("/pages/{slug}", handlers::halaman::admin_update);
            route.get("/audit-logs", handlers::audit::admin_index);
        });
}
