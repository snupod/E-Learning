use app::modules::pengaturan::domain::health::{CekLayanan, StatusLayanan, status_laporan, url_probe};

#[test]
fn alur_pengaturan_health_cek() {
    assert_eq!(
        url_probe("elasticsearch", "http://es:9200").as_deref(),
        Some("http://es:9200/_cluster/health")
    );
    assert_eq!(
        url_probe("minio", "http://minio:9000").as_deref(),
        Some("http://minio:9000/minio/health/live")
    );
    assert_eq!(
        url_probe("mailpit", "http://mail:8025").as_deref(),
        Some("http://mail:8025/api/v1/info")
    );
}

#[test]
fn sukses_pengaturan_health_cek() {
    // Garis miring akhir basis env dipangkas; status ok hanya dari DB utama sehat.
    assert_eq!(
        url_probe("minio", "http://minio:9000/").as_deref(),
        Some("http://minio:9000/minio/health/live")
    );
    let sehat = CekLayanan {
        nama: "mariadb",
        status: StatusLayanan::Sehat,
        ms: 1,
        detail: "ok".to_owned(),
    };
    assert_eq!(status_laporan(&sehat), "ok");
}

#[test]
fn gagal_pengaturan_health_cek_db_utama_gagal() {
    let gagal = CekLayanan {
        nama: "mariadb",
        status: StatusLayanan::Gagal,
        ms: 1500,
        detail: "timeout".to_owned(),
    };
    assert_eq!(status_laporan(&gagal), "degraded");
    assert!(url_probe("layanan-asing", "http://x:1").is_none());
}

#[test]
fn peringatan_pengaturan_health_cek_basis_kosong_tidak_dikonfigurasi() {
    assert!(url_probe("elasticsearch", "").is_none());
    assert!(url_probe("elasticsearch", "   ").is_none());
    let cek = CekLayanan::tidak_dikonfigurasi("elasticsearch");
    assert_eq!(cek.status, StatusLayanan::TidakDikonfigurasi);
    assert_eq!(cek.status.sebagai_str(), "tidak_dikonfigurasi");
    assert!(!cek.status.ok());
}
