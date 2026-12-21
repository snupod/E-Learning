pub mod batas_framework;
pub mod batas_modul;
pub mod matriks_uji;
pub mod paritas_skema;
pub mod performa;

use laravel::Application;
use laravel::foundation::ApplicationBuilder;

/// Create a fresh application for tests, reading `.env.testing` or `.env` with the overrides below.
pub fn create() -> Application {
    configure().create()
}

pub fn configure() -> ApplicationBuilder {
    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            ("APP_ENV", "testing"),
            ("APP_DEBUG", "true"),
            ("BCRYPT_ROUNDS", "4"),
            ("BROADCAST_CONNECTION", "discard"),
            ("CACHE_STORE", "memory"),
            ("FEATURE_STORE", "memory"),
            ("INERTIA_SSR", "false"),
            ("MAIL_MAILER", "log"),
            ("OTEL_SDK_DISABLED", "true"),
            ("QUEUE_CONNECTION", "sync"),
            // Adaptor penyimpanan objek dibangun saat halaman meminta presign;
            // nilai sama dengan `.env` dev karena test presign memeriksa bentuk
            // URL (bucket + endpoint publik). Presign tidak memanggil S3 nyata.
            ("S3_BUCKET", "lms-media"),
            ("S3_ENDPOINT", "http://127.0.0.1:9000"),
            ("S3_PUBLIC_ENDPOINT", "http://127.0.0.1:9000"),
            ("S3_ACCESS_KEY", "admin"),
            ("S3_SECRET_KEY", "adminpassword"),
            ("SEARCH_ENGINE", "database"),
            ("SESSION_DRIVER", "memory"),
            ("SMS_SENDER", "log"),
            ("WORKFLOW_STORE", "memory"),
        ])
        .refresh_database()
}
