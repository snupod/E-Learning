use std::time::{Duration, Instant};

use app::modules::pembayaran::domain::{
    FaktaNotifikasi, StatusBayar, boleh_transisi, nominal_cocok, petakan_status, tanda_tangan_untuk,
    verifikasi_tanda_tangan,
};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pembayaran_webhook() {
    let order = "lms-456789-654321-1700000000000";
    let tanda_tangan = tanda_tangan_untuk(order, "200", "150000.00", "kunci-performa");
    let fakta = FaktaNotifikasi {
        transaction_status: "settlement",
        status_code: "200",
        fraud_status: None,
    };
    let mulai = Instant::now();

    for _ in 0..2_000 {
        assert!(verifikasi_tanda_tangan(
            order,
            "200",
            "150000.00",
            &tanda_tangan,
            "kunci-performa"
        ));
    }
    for _ in 0..100_000 {
        assert_eq!(petakan_status(&fakta), Some(StatusBayar::Settlement));
        assert!(boleh_transisi(StatusBayar::Pending, StatusBayar::Settlement));
        assert!(nominal_cocok("150000.00", 150_000));
    }

    periksa("pembayaran_webhook", Duration::from_secs(5), mulai.elapsed());
}
