use std::time::{Duration, Instant};

use app::modules::pembayaran::domain::{JenisProdukAi, durasi_hari_ai, periksa_checkout_ai};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pembayaran_ai_checkout() {
    let mulai = Instant::now();

    for i in 0..100_000u32 {
        let order = format!("ai-pro_monthly-{i}-1700000000000");
        let jenis = periksa_checkout_ai(&order, "subscription", 30, 49_000).expect("checkout AI valid");
        assert_eq!(jenis, JenisProdukAi::Subscription);
        assert_eq!(durasi_hari_ai(jenis, 30), 30);
        assert_eq!(durasi_hari_ai(JenisProdukAi::Topup, 50_000), 0);
    }

    periksa("pembayaran_ai_checkout", Duration::from_secs(5), mulai.elapsed());
}
