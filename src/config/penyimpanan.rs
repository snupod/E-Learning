use laravel::config::Section;

/// Konfigurasi penyimpanan objek S3/MinIO (adaptor penyimpan + TTL media).
#[derive(Debug, Clone, Section)]
pub struct Penyimpanan {
    #[env("S3_BUCKET")]
    pub bucket: Option<String>,
    /// Region; kosong jatuh ke `us-east-1` di adaptor.
    #[env("S3_REGION")]
    pub region: Option<String>,
    /// Endpoint internal (akses server-side).
    #[env("S3_ENDPOINT")]
    pub endpoint: Option<String>,
    /// Endpoint publik khusus presign; kosong jatuh ke endpoint internal.
    #[env("S3_PUBLIC_ENDPOINT")]
    pub public_endpoint: Option<String>,
    #[env("S3_FORCE_PATH_STYLE", default = false)]
    pub force_path_style: bool,
    #[env("S3_ACCESS_KEY")]
    pub access_key: Option<String>,
    #[env("S3_SECRET_KEY")]
    pub secret_key: Option<String>,
    /// TTL presign unggah (detik); tak terisi jatuh ke bawaan domain media.
    #[env("S3_UPLOAD_TTL_SEC")]
    pub upload_ttl_sec: Option<u64>,
    /// TTL presign playback (detik); tak terisi jatuh ke bawaan domain media.
    #[env("S3_PLAYBACK_TTL_SEC")]
    pub playback_ttl_sec: Option<u64>,
}
