//! Rute HTTP modul media.
//!
//! Terdaftar di grup api (`src/routes/api.rs`, prefix `/api`).
//!
//! Padanan rute lama: `POST media/presign-upload`, `POST media/complete`
//! (baru: konfirmasi unggahan presign), `GET media/playback`,
//! `POST media/complete-thumbnail`, `GET media/raw/:prefix/:file` (publik).

use laravel::auth::Authenticate;
use laravel::routing::Router;

use super::handlers;

pub fn routes(route: &mut Router) {
    route.get("/media/raw/{prefix}/{file}", handlers::media::raw);

    route.prefix("/media").middleware(Authenticate).group(|route| {
        route.post("/presign-upload", handlers::media::presign_upload);
        route.post("/complete", handlers::media::complete);
        route.get("/playback", handlers::media::playback);
        route.post("/complete-thumbnail", handlers::media::complete_thumbnail);
    });
}
