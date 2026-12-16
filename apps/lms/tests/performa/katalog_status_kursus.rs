use std::time::{Duration, Instant};

use app::modules::katalog::domain::{StatusKursus, transisi_submit};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_katalog_status_kursus() {
    let mulai = Instant::now();
    // Tiap iterasi submit dari Draft; loop lama berosilasi Draft<->PendingReview
    // sehingga 100.000 (genap) selalu berakhir Draft — diperbaiki saat pemindahan.
    let mut status = StatusKursus::Draft;
    for _ in 0..100_000 {
        status = transisi_submit(StatusKursus::Draft)
            .map(|t| t.status)
            .unwrap_or(StatusKursus::Draft);
    }
    assert_eq!(status, StatusKursus::PendingReview);
    periksa("katalog_status_kursus", Duration::from_secs(5), mulai.elapsed());
}
