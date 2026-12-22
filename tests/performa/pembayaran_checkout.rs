use std::time::{Duration, Instant};

use app::modules::pembayaran::domain::{buat_order_id, periksa_checkout_kursus, periksa_format_kupon};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pembayaran_checkout() {
    let mulai = Instant::now();

    for i in 0..100_000i64 {
        assert!(periksa_checkout_kursus(true, 150_000, false).is_ok());
        assert_eq!(periksa_format_kupon(" promo-10 ").expect("kupon sah"), "PROMO-10");
        assert!(buat_order_id(123_456_789, 987_654_321, i).starts_with("lms-456789-654321-"));
    }

    periksa("pembayaran_checkout", Duration::from_secs(5), mulai.elapsed());
}
