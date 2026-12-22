use std::time::{Duration, Instant};

use app::modules::sosial::domain::{JenisNotifikasi, dedup_penerima, jatuh_tempo_ping, target_balasan_diskusi};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_sosial_notifikasi() {
    let kandidat: Vec<u64> = (1..=1_000).collect();
    let mulai = Instant::now();

    for _ in 0..50 {
        let tujuan = dedup_penerima(&kandidat);
        assert_eq!(tujuan.len(), 1_000);
    }
    for i in 0..100_000u64 {
        let jenis = JenisNotifikasi::dari_str_atau_system(match i % 8 {
            0 => "course_welcome",
            1 => "announcement",
            2 => "review_reply",
            3 => "tidak-dikenal",
            _ => "system",
        });
        assert!(JenisNotifikasi::SEMUA.contains(&jenis));
        assert_eq!(target_balasan_diskusi(9, 1, Some(2)), vec![1, 2]);
        let sejak_ping = i % 30;
        assert_eq!(jatuh_tempo_ping(sejak_ping), sejak_ping >= 25);
    }

    periksa("sosial_notifikasi", Duration::from_secs(5), mulai.elapsed());
}
