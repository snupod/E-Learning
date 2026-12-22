use laravel::config::Section;

/// Konfigurasi mesin pencari (Elasticsearch) modul pencarian.
#[derive(Debug, Clone, Section)]
pub struct Pencarian {
    /// Node Elasticsearch; kosong jatuh ke bawaan domain di modul.
    #[env("ES_NODE")]
    pub node: Option<String>,
    /// Basic auth Elasticsearch (`ES_USERNAME`/`ES_PASSWORD`); kosong berarti
    /// tanpa autentikasi.
    #[env("ES_USERNAME")]
    pub username: Option<String>,
    #[env("ES_PASSWORD")]
    pub password: Option<String>,
    /// Nama indeks/alias kursus; kosong jatuh ke bawaan domain di modul.
    #[env("ES_INDEX_COURSES")]
    pub index_courses: Option<String>,
    #[env("ES_SHARDS")]
    pub shards: Option<u64>,
    #[env("ES_REPLICAS")]
    pub replicas: Option<u64>,
    #[env("ES_REFRESH_INTERVAL")]
    pub refresh_interval: Option<String>,
    /// Interval sinkron berkala pencarian (milidetik); kosong jatuh ke bawaan
    /// domain. Dipakai penjadwalan di `src/console/mod.rs`.
    #[env("ES_SYNC_INTERVAL_MS")]
    pub sync_interval_ms: Option<u64>,
}
