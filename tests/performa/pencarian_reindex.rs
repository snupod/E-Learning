use std::time::{Duration, Instant};

use app::modules::pencarian::domain::{
    FaktaKursusDokumen, buat_dokumen, definisi_indeks, interval_valid_ms, nama_indeks_versi,
};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pencarian_reindex() {
    let fakta = FaktaKursusDokumen {
        id: 1,
        title: "Kursus Rust Performa".to_owned(),
        slug: "kursus-rust-performa".to_owned(),
        summary: "Ringkasan kursus performa reindex".to_owned(),
        description: "Deskripsi kursus performa reindex yang cukup panjang.".to_owned(),
        price: 50_000,
        status: "published".to_owned(),
        students_count: 10,
        rating_avg: 4.5,
        rating_count: 2,
        mentor_name: Some("Mentor Performa".to_owned()),
        category_id: Some(3),
        category_name: Some("Pemrograman".to_owned()),
        ..Default::default()
    };
    let mulai = Instant::now();

    for i in 0..100_000u64 {
        assert!(nama_indeks_versi("lms-courses", i, "abcdef12").starts_with("lms-courses-v-"));
        assert_eq!(definisi_indeks(None, None, None).shards, 1);
        let interval = interval_valid_ms(Some(i));
        assert_eq!(interval, if i >= 1_000 { i } else { 3_600_000 });
    }
    for _ in 0..10_000 {
        let dokumen = buat_dokumen(&fakta);
        assert_eq!(dokumen.currency, "IDR");
        assert!(!dokumen.is_free);
    }

    periksa("pencarian_reindex", Duration::from_secs(5), mulai.elapsed());
}
