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

/// Test configuration without per-test transaction isolation
/// ([`refresh_database`](ApplicationBuilder::refresh_database)). For features
/// that run DDL at runtime: MariaDB DDL implicitly commits, so it can't live
/// inside the test's isolation transaction. The test sets up and cleans its
/// own database (see `tests/demo.rs`).
pub fn configure_tanpa_refresh() -> ApplicationBuilder {
    crate::configure().for_testing(env!("CARGO_MANIFEST_DIR")).with_envs([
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
        ("SEARCH_ENGINE", "database"),
        ("SESSION_DRIVER", "memory"),
        ("SMS_SENDER", "log"),
        ("WORKFLOW_STORE", "memory"),
    ])
}

pub fn configure() -> ApplicationBuilder {
    configure_tanpa_refresh().refresh_database()
}
