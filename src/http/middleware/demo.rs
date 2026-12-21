//! Middleware demo: pulihkan data ke baseline saat sesi demo berakhir lewat logout.

use laravel::auth::Auth;
use laravel::http::{Method, Next, Request, Response, middleware};

use crate::config::demo::Demo;
use crate::modules::identitas::models::User;

/// Bila pengguna yang sedang masuk melakukan `POST /logout` pada instalasi demo, data
/// dikembalikan ke keadaan awal setelah logout selesai.
#[middleware]
pub async fn setelah_keluar(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    let demo_terpasang = laravel::config().section::<Demo>().aktif;
    let keluar = demo_terpasang
        && request.method() == Method::POST
        && request.path() == "/logout"
        && auth.user().await?.is_some();

    let response = next.run(request).await;

    if keluar {
        // Kegagalan pemulihan dilaporkan, bukan menggagalkan logout yang sudah berhasil.
        if let Err(galat) = crate::demo::pulihkan().await {
            laravel::report(galat);
        }
    }

    Ok(response)
}
