use std::time::{Duration, Instant};

use app::modules::pengaturan::domain::halaman::validasi_simpan;
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pengaturan_halaman_simpan() {
    let konten = "<p>isi halaman</p>".repeat(100);
    let judul_maks = "a".repeat(160);
    let mulai = Instant::now();

    for _ in 0..10_000 {
        assert!(validasi_simpan("privasi", &judul_maks, &konten).is_ok());
        assert!(validasi_simpan("privasi", "   ", &konten).is_err());
        assert!(validasi_simpan("promo", "Judul", &konten).is_err());
    }

    periksa("pengaturan_halaman_simpan", Duration::from_secs(5), mulai.elapsed());
}
