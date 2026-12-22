use std::time::{Duration, Instant};

use app::modules::belajar::domain::normalisasi_isi_catatan;
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_belajar_catatan() {
    let isi = format!("  {}  ", "poin penting bab ini. ".repeat(400));
    let mulai = Instant::now();

    for _ in 0..10_000 {
        let tersimpan = normalisasi_isi_catatan(&isi).expect("isi dalam batas");
        assert!(tersimpan.starts_with("poin penting"));
        assert_eq!(normalisasi_isi_catatan("   \n\t ").expect("kosong sah"), "");
    }

    periksa("belajar_catatan", Duration::from_secs(5), mulai.elapsed());
}
