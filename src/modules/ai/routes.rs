//! Rute HTTP modul ai.
//!
//! Terdaftar di grup api (`src/routes/api.rs`, prefix `/api`) saat integrasi.
//! Padanan rute lama: `ai/sessions` CRUD + pesan (terautentikasi),
//! `ai/guest/message` (publik), `ai/billing` usage/products/pricing/
//! orders-me/checkout/dev-settle (terautentikasi; pricing admin di actions).
//! Webhook AI TIDAK ada di sini — milik modul pembayaran.
//!
//! Grup terautentikasi memakai guard token API (`Authenticate::via`) yang
//! menerima bearer `api_tokens` maupun cookie sesi (fallback guard), supaya
//! klien eksternal ber-token dan SPA bersesi sama-sama jalan. Halaman web
//! modul ini tetap di grup web dengan sesi biasa.

use laravel::auth::Authenticate;
use laravel::routing::Router;

use crate::http::middleware::{PeranMinimum, require_role};
use crate::modules::identitas::guard::ApiTokens;

use super::handlers;

pub fn routes(route: &mut Router) {
    route.post("/ai/guest/message", handlers::sesi::pesan_tamu);

    route
        .prefix("/ai/sessions")
        .middleware(Authenticate::via::<ApiTokens>())
        .group(|route| {
            route.get("/", handlers::sesi::daftar);
            route.post("/", handlers::sesi::buat);
            route.delete("/", handlers::sesi::hapus_semua);
            route.get("/{id}", handlers::sesi::ambil);
            route.patch("/{id}", handlers::sesi::ganti_judul);
            route.delete("/{id}", handlers::sesi::hapus);
            route.post("/{id}/messages", handlers::sesi::tambah_pesan);
            route.get("/{id}/messages/stream", handlers::sesi::stream_pesan);
        });

    route
        .prefix("/ai/billing")
        .middleware(Authenticate::via::<ApiTokens>())
        .group(|route| {
            route.get("/usage", handlers::tagihan::usage);
            route.get("/products", handlers::tagihan::products);
            route
                .get("/pricing", handlers::tagihan::ambil_pricing)
                .middleware(require_role(PeranMinimum::Admin));
            route
                .put("/pricing", handlers::tagihan::ubah_pricing)
                .middleware(require_role(PeranMinimum::Admin));
            route.get("/orders/me", handlers::tagihan::orders_me);
            route.post("/checkout", handlers::tagihan::checkout);
            route.post("/dev-settle", handlers::tagihan::dev_settle);
        });
}
