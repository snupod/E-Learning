use std::time::{Duration, Instant};

use app::modules::katalog::domain::{JenisDiskon, hitung_potongan};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_katalog_kupon() {
    let mulai = Instant::now();
    let mut total = 0i64;
    for _ in 0..100_000 {
        total += hitung_potongan(JenisDiskon::Percent, 25, 100_000);
    }
    assert_eq!(total, 2_500_000_000);
    periksa("katalog_kupon", Duration::from_secs(5), mulai.elapsed());
}
