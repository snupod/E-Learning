use std::time::{Duration, Instant};

use app::modules::identitas::domain::otp::{self, KeputusanVerifikasi};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_otp() {
    let sekarang: jiff::Timestamp = "2026-12-16T10:00:00Z".parse().expect("waktu uji valid");
    let berakhir = otp::berakhir_pada(sekarang);
    let mulai = Instant::now();

    for angka in 0..100_000u32 {
        let kode = otp::kode_dari(angka % 1_000_000);
        assert!(otp::kode_valid(&kode));
        assert_eq!(
            otp::nilai_verifikasi(berakhir, i64::from(angka % 5), sekarang),
            KeputusanVerifikasi::Boleh
        );
        assert!(otp::tujuan_pemulihan(&kode).starts_with("reset:"));
    }
    assert_eq!(
        otp::nilai_verifikasi(berakhir, otp::MAKS_PERCOBAAN, sekarang),
        KeputusanVerifikasi::PercobaanHabis
    );

    periksa("identitas_otp", Duration::from_secs(5), mulai.elapsed());
}
