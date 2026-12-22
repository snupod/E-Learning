use std::time::{Duration, Instant};

use app::modules::sosial::domain::{agregat_rating, validasi_rating};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_sosial_ulasan() {
    let nilai: Vec<i64> = (0..100_000).map(|i| i % 5 + 1).collect();
    let mulai = Instant::now();

    for _ in 0..100 {
        let (rata, jumlah) = agregat_rating(&nilai);
        assert_eq!(jumlah, 100_000);
        assert!((3.0..=3.1).contains(&rata), "rata {rata} di luar dugaan");
    }
    for _ in 0..1_000_000 {
        assert_eq!(agregat_rating(&[]), (0.0, 0));
    }
    for i in 1..=100_000 {
        assert_eq!(validasi_rating(i % 5 + 1).expect("rating sah"), (i % 5 + 1));
    }

    periksa("sosial_ulasan", Duration::from_secs(5), mulai.elapsed());
}
