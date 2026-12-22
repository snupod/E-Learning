use std::time::{Duration, Instant};

use app::modules::ai::domain::sesi::{JUDUL_BAWAAN, boleh_tambah_pesan, judul_untuk, potongan_delta};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_ai_sesi() {
    let teks = "kata ".repeat(20_000);
    let mulai = Instant::now();

    for _ in 0..20 {
        let potongan = potongan_delta(&teks);
        assert_eq!(potongan.concat(), teks);
    }
    for _ in 0..100_000 {
        assert_eq!(judul_untuk("halo dunia", JUDUL_BAWAAN), "halo dunia");
        assert!(boleh_tambah_pesan(399, 400));
    }

    periksa("ai_sesi", Duration::from_secs(5), mulai.elapsed());
}
