use std::time::{Duration, Instant};

use app::modules::media::domain::media::{JenisMedia, ekstensi_dari, pola_key, ukuran_nyata_sah, validasi_presign};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_media_presign() {
    let mulai = Instant::now();

    for i in 0..10_000u32 {
        let (jenis, nama, mime, ukuran) = match i % 3 {
            0 => (JenisMedia::Video, "kuliah.mp4", "video/mp4", 600 * 1024 * 1024),
            1 => (JenisMedia::Avatar, "foto.JPEG", "image/jpeg", 2 * 1024 * 1024),
            _ => (JenisMedia::Attachment, "tugas.pdf", "application/pdf", 5 * 1024 * 1024),
        };
        let siap = validasi_presign("mentor", jenis, nama, mime, ukuran).expect("presign sah");
        assert!(ukuran_nyata_sah(siap.jenis, ukuran));
        let key = pola_key(siap.jenis, "123e4567-e89b-12d3-a456-426614174000", &siap.ekstensi);
        assert!(key.starts_with(siap.jenis.sebagai_str()));
        assert!(ekstensi_dari(nama, jenis).is_some());
    }

    periksa("media_presign", Duration::from_secs(5), mulai.elapsed());
}
