use std::time::{Duration, Instant};

use app::modules::belajar::domain::{SumberEnrollment, pemilik_atau_admin, periksa_enroll_baru, periksa_grant_manual};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_belajar_enrollment() {
    let mulai = Instant::now();
    let mut lolos = 0u32;

    for i in 0..100_000u32 {
        let terbit = i % 2 == 0;
        let harga = if i % 5 == 0 { 100_000 } else { 0 };
        let sumber = if i % 3 == 0 {
            SumberEnrollment::Purchased
        } else {
            SumberEnrollment::Free
        };
        if periksa_enroll_baru(terbit, false, false, harga, sumber).is_ok() {
            lolos += 1;
        }
        if periksa_grant_manual(terbit).is_ok() {
            lolos += 1;
        }
        assert!(pemilik_atau_admin(false, 7, 7));
    }
    assert!(lolos > 0);

    periksa("belajar_enrollment", Duration::from_secs(5), mulai.elapsed());
}
