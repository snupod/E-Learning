use std::time::{Duration, Instant};

use app::modules::media::domain::media::{JenisMedia, KonteksPlayback, boleh_playback, key_playback_valid};
use app::testing::performa::periksa;

fn konteks(jenis: Option<JenisMedia>, peran: &str) -> KonteksPlayback {
    KonteksPlayback {
        jenis,
        peran: peran.to_owned(),
        ..Default::default()
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_media_playback() {
    let mut peserta = konteks(Some(JenisMedia::Video), "student");
    peserta.terdaftar = true;
    let admin = konteks(None, "admin");
    let publik = konteks(Some(JenisMedia::Thumbnail), "student");
    let mulai = Instant::now();

    for _ in 0..100_000 {
        assert!(boleh_playback(&peserta));
        assert!(boleh_playback(&admin));
        assert!(boleh_playback(&publik));
        assert!(key_playback_valid("video/abc-123.mp4"));
        assert!(!key_playback_valid("image/abc.png"));
    }

    periksa("media_playback", Duration::from_secs(5), mulai.elapsed());
}
