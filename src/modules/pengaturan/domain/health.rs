//! Health agregat: nama layanan, pemetaan URL probe dari basis env,
//! dan aturan status laporan (port keputusan `health.service.ts` lama).

/// Nama layanan DB utama.
pub const DB_UTAMA: &str = "mariadb";
/// Nama layanan Elasticsearch.
pub const ELASTICSEARCH: &str = "elasticsearch";
/// Nama layanan MinIO.
pub const MINIO: &str = "minio";
/// Nama layanan Mailpit.
pub const MAILPIT: &str = "mailpit";

/// Status satu cek layanan.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StatusLayanan {
    /// Probe berhasil.
    Sehat,
    /// Probe gagal (basis env terisi tetapi layanan tidak merespons sehat).
    Gagal,
    /// Basis env kosong: bukan kegagalan, hanya belum dikonfigurasi.
    TidakDikonfigurasi,
}

impl StatusLayanan {
    /// Bentuk string untuk respons (`sehat`, `gagal`, `tidak_dikonfigurasi`).
    pub fn sebagai_str(&self) -> &'static str {
        match self {
            StatusLayanan::Sehat => "sehat",
            StatusLayanan::Gagal => "gagal",
            StatusLayanan::TidakDikonfigurasi => "tidak_dikonfigurasi",
        }
    }

    /// Cek dianggap sehat hanya pada [`StatusLayanan::Sehat`].
    pub fn ok(&self) -> bool {
        matches!(self, StatusLayanan::Sehat)
    }
}

/// Hasil satu cek layanan, sebelum serialisasi oleh adaptor/aksi.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CekLayanan {
    pub nama: &'static str,
    pub status: StatusLayanan,
    pub ms: u64,
    pub detail: String,
}

impl CekLayanan {
    /// Cek untuk layanan yang basis env-nya kosong.
    pub fn tidak_dikonfigurasi(nama: &'static str) -> Self {
        Self {
            nama,
            status: StatusLayanan::TidakDikonfigurasi,
            ms: 0,
            detail: "tidak dikonfigurasi".to_owned(),
        }
    }
}

/// URL probe HTTP per layanan dari basis env, dipangkas garis miring akhirnya.
/// `None` bila basis kosong (tidak dikonfigurasi) atau nama tak dikenal.
pub fn url_probe(nama: &str, basis: &str) -> Option<String> {
    let dasar = basis.trim().trim_end_matches('/');
    if dasar.is_empty() {
        return None;
    }
    match nama {
        ELASTICSEARCH => Some(format!("{dasar}/_cluster/health")),
        MINIO => Some(format!("{dasar}/minio/health/live")),
        MAILPIT => Some(format!("{dasar}/api/v1/info")),
        _ => None,
    }
}

/// Status laporan keseluruhan (perilaku lama: `ok` hanya bila DB utama sehat).
pub fn status_laporan(cek_db_utama: &CekLayanan) -> &'static str {
    if cek_db_utama.status.ok() { "ok" } else { "degraded" }
}
