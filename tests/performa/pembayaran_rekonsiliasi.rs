use std::time::{Duration, Instant};

use app::modules::pembayaran::domain::{kandidat_rekonsiliasi, kedaluwarsa_paksa};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pembayaran_rekonsiliasi() {
    let mulai = Instant::now();

    for i in 0..1_000_000i64 {
        let i = std::hint::black_box(i);
        match i % 3 {
            0 => assert!(kedaluwarsa_paksa(std::hint::black_box(100_000), 24)),
            1 => assert!(!kedaluwarsa_paksa(std::hint::black_box(1_000), 24)),
            _ => assert!(kandidat_rekonsiliasi(std::hint::black_box(60), None)),
        }
    }

    periksa("pembayaran_rekonsiliasi", Duration::from_secs(5), mulai.elapsed());
}
