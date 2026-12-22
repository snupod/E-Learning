use std::time::{Duration, Instant};

use app::modules::identitas::domain::akun::{KeputusanMasuk, keputusan_masuk};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_masuk() {
    let mulai = Instant::now();

    for i in 0..1_000_000u32 {
        let i = std::hint::black_box(i);
        let sandi_cocok = i % 2 == 0;
        let aktif = i % 3 == 0;
        let hasil = keputusan_masuk(sandi_cocok, aktif);
        if !sandi_cocok {
            assert_eq!(hasil, KeputusanMasuk::KredensialSalah);
        } else if !aktif {
            assert_eq!(hasil, KeputusanMasuk::AkunNonaktif);
        } else {
            assert_eq!(hasil, KeputusanMasuk::Boleh);
        }
    }

    periksa("identitas_masuk", Duration::from_secs(5), mulai.elapsed());
}
