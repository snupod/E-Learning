use std::time::{Duration, Instant};

use app::modules::identitas::domain::{akun::boleh_minta_pemulihan, otp};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_pemulihan_sandi() {
    let sekarang: jiff::Timestamp = "2026-12-16T10:00:00Z".parse().expect("waktu uji valid");
    let berakhir = otp::berakhir_pada(sekarang);
    let mulai = Instant::now();

    for i in 0..100_000u32 {
        assert!(boleh_minta_pemulihan(i64::from(i % 3), true, true));
        let kode = otp::kode_dari(i);
        assert!(otp::tujuan_pemulihan(&kode).starts_with("reset:"));
        assert_eq!(
            otp::nilai_verifikasi(berakhir, 0, sekarang),
            otp::KeputusanVerifikasi::Boleh
        );
    }

    periksa("identitas_pemulihan_sandi", Duration::from_secs(5), mulai.elapsed());
}
