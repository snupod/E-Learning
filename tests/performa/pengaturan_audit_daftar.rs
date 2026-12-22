use std::time::{Duration, Instant};

use app::modules::pengaturan::domain::audit::halaman_daftar;
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pengaturan_audit_daftar() {
    let mulai = Instant::now();

    for i in 0..1_000_000u64 {
        let halaman = (i % 700).clamp(1, 500);
        let batas = (i % 130).clamp(1, 100);
        assert_eq!(halaman_daftar(Some(i % 700), Some(i % 130)), (halaman, batas));
    }

    periksa("pengaturan_audit_daftar", Duration::from_secs(5), mulai.elapsed());
}
