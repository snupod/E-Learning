use laravel::auth::EmailVerification;
use laravel::prelude::*;

use crate::modules::identitas::models::User;

/// Halaman verifikasi email framework (tautan bertanda): model guard sesi identitas
/// memakai `MustVerifyEmail`, jadi framework menuntut handler ini ada agar boot
/// testing sah. Alur verifikasi utama modul identitas tetap challenge kode
/// (`POST /auth/email/verify`); tidak ada yang mengirim tautan framework.
#[laravel::auth::page(verify_email)]
pub async fn verifikasi_email(verification: EmailVerification<User>) -> laravel::Result<Redirect> {
    verification.verify().await?;

    // Fallback intended = handler beranda katalog (halaman `/`), menggantikan
    // scaffold Welcome yang dihapus.
    Ok(
        Redirect::intended(crate::modules::katalog::handlers::halaman::beranda, ())
            .with("status", "Email Anda telah terverifikasi."),
    )
}

pub fn routes(route: &mut Router) {
    route.get("/verify-email/{id}/{hash}", verifikasi_email);

    // Dashboard admin lintas modul (handler tingkat aplikasi).
    route
        .get("/admin", crate::http::handlers::admin::dashboard)
        .middleware((
            laravel::auth::Authenticate,
            crate::http::middleware::require_role(crate::http::middleware::PeranMinimum::Admin),
        ));

    // Rute JSON/API sesi identitas (`/auth/*`, `/users/*`) — tetap di grup web
    // agar login sesi halaman web dan API lama berbagi guard yang sama.
    crate::modules::identitas::routes(route);

    // Halaman Inertia tiap modul, tepat satu kali, sebelum fallback.
    crate::modules::identitas::handlers::halaman::routes_halaman(route);
    crate::modules::pengaturan::handlers::halaman::routes_halaman(route);
    crate::modules::katalog::handlers::halaman::routes_halaman(route);
    crate::modules::pencarian::handlers::halaman::routes_halaman(route);
    crate::modules::belajar::handlers::halaman::routes_halaman(route);
    crate::modules::sosial::handlers::halaman::routes_halaman(route);
    crate::modules::pembayaran::handlers::halaman::routes_halaman(route);
    // Modul ai tidak punya halaman web — UI-nya app terpisah (Web AI, /5174)
    // yang memakai API AI via Bearer token.

    route.fallback(async || laravel::abort(404));
}
