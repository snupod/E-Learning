//! Rute HTTP modul pencarian. Belum terdaftar ke grup rute mana pun;
//! integrator mendaftarkannya ke grup api (lihat CATATAN).

use laravel::auth::Authenticate;
use laravel::routing::Router;

use crate::http::middleware::{PeranMinimum, require_role};

use super::handlers::pencarian;

pub fn routes(route: &mut Router) {
    // Publik
    route.get("/search/courses", pencarian::index);

    // Admin (wajib masuk; peran admin ditegakkan handler)
    route
        .middleware((Authenticate, require_role(PeranMinimum::Admin)))
        .group(|route| {
            route.post("/admin/search/reindex", pencarian::reindex);
        });
}
