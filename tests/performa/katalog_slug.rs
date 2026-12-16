use std::time::{Duration, Instant};

use app::modules::katalog::domain::slugify;
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_katalog_slug() {
    let mulai = Instant::now();
    let panjang = "Kursus ".repeat(2000);
    for _ in 0..1000 {
        assert!(slugify(&panjang).chars().count() <= 90);
    }
    periksa("katalog_slug", Duration::from_secs(5), mulai.elapsed());
}
