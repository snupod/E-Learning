use std::time::{Duration, Instant};

use app::modules::ai::domain::langganan::{hitung_perpanjangan, pro_aktif, tanggal_hari_ini};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_ai_pemenuhan() {
    let sekarang: jiff::Timestamp = "2026-12-16T10:00:00Z".parse().expect("waktu uji valid");
    let nanti: jiff::Timestamp = "2027-01-01T00:00:00Z".parse().expect("waktu uji valid");
    let mulai = Instant::now();

    for _ in 0..100_000 {
        let hasil = hitung_perpanjangan(sekarang, None, None, 30, false).expect("perpanjangan baru");
        assert_eq!(hasil.mulai, sekarang);
        assert!(pro_aktif("active", nanti, sekarang));
        assert_eq!(tanggal_hari_ini(sekarang).to_string(), "2026-12-16");
    }

    periksa("ai_pemenuhan", Duration::from_secs(5), mulai.elapsed());
}
