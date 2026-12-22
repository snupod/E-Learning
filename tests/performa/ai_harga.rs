use std::time::{Duration, Instant};

use app::modules::ai::domain::harga::{
    ProdukLangganan, bawaan_topup, format_rupiah, hitung_pajak, label_topup_custom, sanitasi_langganan, sanitasi_topup,
};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_ai_harga() {
    let topup = bawaan_topup();
    let langganan = vec![ProdukLangganan {
        id: "pro_monthly".to_owned(),
        label: "Pro Bulanan".to_owned(),
        price: 49_000,
        duration_days: 30,
        original_price: Some(99_000),
        discount_label: Some("hemat".to_owned()),
    }];
    let mulai = Instant::now();

    for i in 0..100_000i64 {
        assert_eq!(hitung_pajak(100_000, 11.0), (100_000, 11_000, 111_000));
        assert!(format_rupiah(i * 25).starts_with("Rp"));
        assert!(label_topup_custom(i * 100).starts_with("Top-up saldo Rp"));
        if i % 10 == 0 {
            assert_eq!(sanitasi_topup(topup.clone()).len(), 3);
            assert_eq!(sanitasi_langganan(langganan.clone()).len(), 1);
        }
    }

    periksa("ai_harga", Duration::from_secs(5), mulai.elapsed());
}
