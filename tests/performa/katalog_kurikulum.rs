use std::time::{Duration, Instant};

use app::modules::katalog::domain::{JenisSoal, SoalBaru, periksa_kuis};
use app::testing::performa::periksa;

fn soal_mcq() -> SoalBaru {
    SoalBaru {
        prompt: "Apa itu kepemilikan di Rust?".to_owned(),
        jenis: JenisSoal::Mcq,
        opsi: vec!["Ya".to_owned(), "Tidak".to_owned()],
        indeks_jawaban: Some(0),
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_katalog_kurikulum() {
    let mulai = Instant::now();
    let soal = vec![soal_mcq(); 50];
    for _ in 0..10_000 {
        assert!(periksa_kuis(70, 3, &soal).is_ok());
    }
    periksa("katalog_kurikulum", Duration::from_secs(5), mulai.elapsed());
}
