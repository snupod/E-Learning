//! Rute HTTP modul identitas. Belum didaftarkan ke `src/routes/*` — itu wilayah
//! koordinator (lihat CATATAN integrasi). Bentuknya siap ditempel ke grup web
//! sebagai `routes` modul ini.
//!
//! Path mengikuti kontrak lama di bawah awalan `/auth` dan `/users`. Pembatasan
//! frekuensi (Throttle) mengikuti batas lama per endpoint sebisa mungkin.

use laravel::auth::Authenticate;
use laravel::http::middleware::{Throttle, Timeout};
use laravel::routing::Router;
use laravel::time::ToSpan;

use crate::http::middleware::{PeranMinimum, require_role};

use super::handlers::{autentikasi, pendaftaran, pengguna};

/// Rute publik + rute sesi aktif + rute pengguna/admin modul ini.
pub fn routes(route: &mut Router) {
    route.prefix("/auth").group(|route| {
        // Publik: pendaftaran & challenge email.
        route
            .post("/register/send-otp", pendaftaran::kirim_otp)
            .middleware(Throttle::per_minute(5).bucket("identitas-kirim-otp"));
        route
            .post("/register", pendaftaran::daftar)
            .middleware(Throttle::per_minute(5).bucket("identitas-daftar"));
        route
            .post("/email/verify", pendaftaran::verifikasi_email)
            .middleware(Throttle::per_minute(10).bucket("identitas-verifikasi-email"));
        route
            .post("/email/resend", pendaftaran::kirim_ulang)
            .middleware(Throttle::per_minute(5).bucket("identitas-kirim-ulang"));

        // Publik: pemulihan kata sandi.
        route
            .post("/password/forgot", autentikasi::lupa_sandi)
            .middleware(Throttle::per_minute(3).bucket("identitas-lupa-sandi"));
        route
            .post("/password/reset/verify", autentikasi::periksa_kode_pulih)
            .middleware(Throttle::per_minute(5).bucket("identitas-periksa-kode-pulih"));
        route
            .post("/password/reset", autentikasi::atur_ulang_sandi)
            .middleware(Throttle::per_minute(5).bucket("identitas-atur-ulang-sandi"));

        // Publik: Google & sesi.
        route.get("/google", autentikasi::konfigurasi_google);
        route
            .post("/google", autentikasi::google)
            .middleware(Throttle::per_minute(10).bucket("identitas-google"));
        route
            .post("/login", autentikasi::masuk)
            .middleware(Throttle::per_minute(5).bucket("identitas-masuk"));
        // Logout bisa memulihkan data demo (DEMO_MODE): beri waktu lebih dari
        // batas bawaan 30 detik, terutama saat database jauh.
        route
            .post("/logout", autentikasi::keluar)
            .middleware(Timeout::after(2.minutes()));
        route
            .post("/sso/exchange", autentikasi::tukar_sso)
            .middleware(Throttle::per_minute(10).bucket("identitas-sso-tukar"));

        // Wajib sesi.
        route.middleware(Authenticate).group(|route| {
            route.get("/me", pengguna::saya);
            route.patch("/password", autentikasi::ganti_sandi);
            route.post("/sso/token", autentikasi::terbitkan_sso);
        });
    });

    route.prefix("/users").group(|route| {
        route.middleware(Authenticate).group(|route| {
            // Profil sendiri.
            route.get("/me", pengguna::saya);
            route.patch("/me", pengguna::ubah_saya);

            // Admin (handler memeriksa peran; list/create/export tidak punya target
            // policy, ubah memeriksa UserPolicy::manage).
            route.middleware(require_role(PeranMinimum::Admin)).group(|route| {
                route.get("/", pengguna::daftar_pengguna);
                route.post("/", pengguna::buat_pengguna);
                route.get("/export", pengguna::ekspor_pengguna);
                route.patch("/{id}", pengguna::ubah_pengguna);
            });
        });
    });
}
