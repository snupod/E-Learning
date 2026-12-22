use std::time::{Duration, Instant};

use app::modules::media::domain::media::{boleh_masuk_antrean, key_thumbnail_valid, thumbnail_target};
use app::testing::performa::periksa;

const UUID36: &str = "123e4567-e89b-12d3-a456-426614174000";

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_media_thumbnail() {
    let mulai = Instant::now();

    for i in 0..100_000u32 {
        let ext = if i % 2 == 0 { "png" } else { "jpeg" };
        let key = format!("thumbnail/{UUID36}.{ext}");
        assert!(key_thumbnail_valid(&key));
        assert!(thumbnail_target(&key).expect("target ada").ends_with("_640.webp"));
        assert!(boleh_masuk_antrean(i as u64 % 10));
    }

    periksa("media_thumbnail", Duration::from_secs(5), mulai.elapsed());
}
