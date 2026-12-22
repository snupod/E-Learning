use std::time::{Duration, Instant};

use app::modules::pengaturan::domain::health::{CekLayanan, StatusLayanan, status_laporan, url_probe};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pengaturan_health_cek() {
    let sehat = CekLayanan {
        nama: "mariadb",
        status: StatusLayanan::Sehat,
        ms: 1,
        detail: "ok".to_owned(),
    };
    let mulai = Instant::now();

    for _ in 0..100_000 {
        assert!(url_probe("elasticsearch", "http://es:9200/").is_some());
        assert!(url_probe("minio", "http://minio:9000").is_some());
        assert!(url_probe("mailpit", "http://mail:8025").is_some());
        assert_eq!(status_laporan(&sehat), "ok");
    }

    periksa("pengaturan_health_cek", Duration::from_secs(5), mulai.elapsed());
}
