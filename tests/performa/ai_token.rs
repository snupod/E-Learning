use std::time::{Duration, Instant};

use app::modules::ai::domain::token::{TarifToken, biaya_mikro, estimasi_token};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_ai_token() {
    let teks = "x".repeat(4_000);
    let tarif = TarifToken {
        input_per_1m: 150_000,
        output_per_1m: 75_000,
        cache_per_1m: 30_000,
    };
    let mulai = Instant::now();

    for _ in 0..100_000 {
        let rincian = estimasi_token(&teks, 2, Some("jawaban"));
        assert_eq!(rincian.input, 1_075);
        assert!(biaya_mikro(&rincian, &tarif) > 0);
    }

    periksa("ai_token", Duration::from_secs(5), mulai.elapsed());
}
