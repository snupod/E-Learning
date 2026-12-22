use std::time::{Duration, Instant};

use app::modules::ai::domain::tamu::{boleh_tamu, kunci_tamu};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_ai_tamu() {
    let mulai = Instant::now();

    for i in 0..1_000_000u64 {
        let tanggal = if i % 2 == 0 { "2026-12-16" } else { "2026-12-17" };
        assert!(kunci_tamu("203.0.113.7", tanggal).starts_with("ai:tamu:203.0.113.7:"));
        let jumlah = i % 7;
        assert_eq!(boleh_tamu(jumlah), jumlah <= 5);
    }

    periksa("ai_tamu", Duration::from_secs(5), mulai.elapsed());
}
