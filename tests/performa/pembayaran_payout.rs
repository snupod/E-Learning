use std::time::{Duration, Instant};

use app::modules::pembayaran::domain::{
    StatusPayout, baris_csv, boleh_diproses, periksa_pembuatan_payout, periksa_penolakan_payout,
};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pembayaran_payout() {
    let sel: Vec<String> = (0..1_000).map(|i| format!("sel-{i}")).collect();
    let alasan = "x".repeat(300);
    let mulai = Instant::now();

    for _ in 0..1_000 {
        assert!(!baris_csv(&sel).is_empty());
    }
    for _ in 0..100_000 {
        assert!(periksa_pembuatan_payout(250_000, " BCA 123456789 a.n. Budi ").is_ok());
        assert!(periksa_penolakan_payout(&alasan).is_ok());
        assert!(boleh_diproses(StatusPayout::Pending));
    }

    periksa("pembayaran_payout", Duration::from_secs(5), mulai.elapsed());
}
