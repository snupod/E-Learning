use std::time::{Duration, Instant};

use app::modules::identitas::domain::{sandi::hmac_sha256_hex, token_api};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_token_api() {
    let sekarang: jiff::Timestamp = "2026-12-16T10:00:00Z".parse().expect("waktu uji valid");
    let mulai = Instant::now();

    for i in 0..10_000u32 {
        let token = format!("token-rahasia-{i}");
        let hash = hmac_sha256_hex("kunci-aplikasi", &["token", &token]);
        assert_eq!(hash.len(), 64);
        assert!(token_api::valid(None, sekarang));
        assert!(token_api::perlu_sentuh(None, sekarang));
        assert_eq!(token_api::nama_token(Some("  ai-web-ponsel  ")), "ai-web-ponsel");
    }

    periksa("identitas_token_api", Duration::from_secs(5), mulai.elapsed());
}
