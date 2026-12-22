use std::time::{Duration, Instant};

use app::modules::sosial::domain::{boleh_akses_forum, boleh_hapus_konten, periksa_isi, urutan_hapus_turunannya};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_sosial_diskusi() {
    let isi = format!("  {}  ", "Halo mentor, bagaimana kabar? ".repeat(60));
    let balasan: Vec<(u64, Option<u64>)> = std::iter::once((1u64, None))
        .chain((2..=200u64).map(|i| (i, Some(i - 1))))
        .collect();
    let mulai = Instant::now();

    for _ in 0..1_000 {
        let urutan = urutan_hapus_turunannya(1, &balasan);
        assert_eq!(urutan.len(), 200);
        assert_eq!(urutan.first(), Some(&200));
        assert_eq!(urutan.last(), Some(&1));
    }
    for _ in 0..10_000 {
        assert!(!periksa_isi(&isi, 3, 2_000).expect("isi dalam batas").is_empty());
        assert!(boleh_akses_forum(false, false, true));
        assert!(boleh_hapus_konten(7, 7, false));
    }

    periksa("sosial_diskusi", Duration::from_secs(5), mulai.elapsed());
}
