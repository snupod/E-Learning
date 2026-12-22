use std::time::{Duration, Instant};

use app::modules::media::domain::media::{key_raw_valid, mime_gambar_dari_key, prefix_raw_valid};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_media_raw() {
    let mulai = Instant::now();

    for i in 0..100_000u32 {
        let prefix = if i % 2 == 0 { "image" } else { "avatar" };
        assert!(prefix_raw_valid(prefix));
        assert!(key_raw_valid(prefix, "banner-640.webp"));
        assert_eq!(mime_gambar_dari_key("image/banner-640.webp"), Some("image/webp"));
        assert!(!prefix_raw_valid("video"));
    }

    periksa("media_raw", Duration::from_secs(5), mulai.elapsed());
}
