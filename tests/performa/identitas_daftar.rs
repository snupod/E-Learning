use std::time::{Duration, Instant};

use app::modules::identitas::domain::akun;
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_daftar() {
    let mulai = Instant::now();

    for _ in 0..100_000 {
        assert_eq!(
            akun::normalisasi_email("  Budi.Santoso@EXAMPLE.com "),
            "budi.santoso@example.com"
        );
        assert!(akun::nama_valid("Budi Santoso"));
        assert!(akun::sandi_valid("rahasia123"));
        assert!(akun::peran_boleh_daftar_publik(akun::PERAN_SISWA));
        assert!(!akun::peran_boleh_daftar_publik(akun::PERAN_MENTOR));
    }

    periksa("identitas_daftar", Duration::from_secs(5), mulai.elapsed());
}
