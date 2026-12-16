use laravel::prelude::*;
use serde_json::json;

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    crate::modules::pengaturan::routes(route);
    crate::modules::katalog::routes(route);
    crate::modules::belajar::routes(route);
    crate::modules::sosial::routes(route);
    crate::modules::media::routes(route);
    crate::modules::pembayaran::routes(route);
    crate::modules::ai::routes(route);
    crate::modules::identitas::handlers::token::routes_token(route);
    crate::modules::pencarian::routes(route);
}
