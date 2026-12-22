use std::time::{Duration, Instant};

use app::modules::pembayaran::domain::{StatusBayar, boleh_klaim_pemenuhan, hitung_fee, hitung_net};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pembayaran_fulfillment() {
    let sekarang: jiff::Timestamp = "2026-12-16T10:00:00Z".parse().expect("waktu uji valid");
    let mulai = Instant::now();

    for _ in 0..100_000 {
        assert_eq!(hitung_fee(200_000, 10.0), 20_000);
        assert_eq!(hitung_net(200_000, 10.0), 180_000);
        assert!(boleh_klaim_pemenuhan(StatusBayar::Settlement, true, None, sekarang));
    }

    periksa("pembayaran_fulfillment", Duration::from_secs(5), mulai.elapsed());
}
