use std::time::{Duration, Instant};

use app::modules::ai::actions::parse_balasan_layanan;
use app::modules::ai::domain::sesi::teks_relay;
use app::testing::performa::periksa;
use serde_json::json;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_ai_relay() {
    let data = json!({
        "choices": [{ "message": { "role": "assistant", "content": "  Halo dunia  " } }],
        "usage": { "prompt_tokens": 100, "completion_tokens": 50 }
    });
    let lampiran: Vec<String> = (0..100).map(|i| format!("berkas-{i}.pdf")).collect();
    let mulai = Instant::now();

    for _ in 0..10_000 {
        let balasan = parse_balasan_layanan(&data).expect("balasan terurai");
        assert_eq!(balasan.teks, "Halo dunia");
        assert!(teks_relay("tanya", &lampiran).starts_with("tanya\n\n[Pengguna melampirkan berkas: "));
    }

    periksa("ai_relay", Duration::from_secs(5), mulai.elapsed());
}
