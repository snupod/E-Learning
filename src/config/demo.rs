use laravel::config::Section;

/// Konfigurasi mode demo publik: saat aktif, data dipulihkan ke baseline
/// setiap pengunjung logout (`DEMO_MODE`).
#[derive(Debug, Clone, Section)]
pub struct Demo {
    #[env("DEMO_MODE", default = false)]
    pub aktif: bool,
}
