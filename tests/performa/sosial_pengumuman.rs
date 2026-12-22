use std::time::{Duration, Instant};

use app::modules::sosial::domain::{boleh_balas_ulasan, boleh_kelola_pengumuman, periksa_isi};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_sosial_pengumuman() {
    let isi = "Pengumuman kelas: ".repeat(250);
    let mulai = Instant::now();

    for _ in 0..10_000 {
        assert!(boleh_kelola_pengumuman(false, true));
        assert!(boleh_balas_ulasan(true, false));
        assert!(!periksa_isi(&isi, 5, 5_000).expect("isi dalam batas").is_empty());
    }

    periksa("sosial_pengumuman", Duration::from_secs(5), mulai.elapsed());
}
