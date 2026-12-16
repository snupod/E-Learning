use laravel::config::Section;

/// Konfigurasi mesin pencari (Elasticsearch) modul pencarian.
#[derive(Debug, Clone, Section)]
pub struct Pencarian {
    /// Node Elasticsearch; kosong jatuh ke bawaan domain di modul.
    #[env("ES_NODE")]
    pub node: Option<String>,
    /// Nama indeks/alias kursus; kosong jatuh ke bawaan domain di modul.
    #[env("ES_INDEX_COURSES")]
    pub index_courses: Option<String>,
    #[env("ES_SHARDS")]
    pub shards: Option<u64>,
    #[env("ES_REPLICAS")]
    pub replicas: Option<u64>,
    #[env("ES_REFRESH_INTERVAL")]
    pub refresh_interval: Option<String>,
    // ES_SYNC_INTERVAL_MS tidak di sini: dibaca modul saat registrasi jadwal
    // (context config belum ada) — lihat interval_sinkron_ms di actions.
}
