use std::time::{Duration, Instant};

use app::modules::identitas::domain::sso::{self, KeadaanToken};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_token_sso() {
    let sekarang: jiff::Timestamp = "2026-12-16T10:00:00Z".parse().expect("waktu uji valid");
    let mulai = Instant::now();

    for i in 0..100_000u32 {
        let berakhir = sso::berakhir_pada(sekarang);
        assert_eq!(sso::nilai(berakhir, None, sekarang), KeadaanToken::Aktif);
        let url = sso::url_pengembalian("https://ai.example.com/", &format!("tok-{i}"));
        assert!(url.starts_with("https://ai.example.com/callback?token=tok-"));
    }

    periksa("identitas_token_sso", Duration::from_secs(5), mulai.elapsed());
}
