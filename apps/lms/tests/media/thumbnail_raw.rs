use app::modules::media::domain::media::{
    MAKS_ANTRIAN_THUMBNAIL, boleh_masuk_antrean, key_raw_valid, key_thumbnail_valid, mime_gambar_dari_key,
    prefix_raw_valid, thumbnail_target,
};

const UUID36: &str = "123e4567-e89b-12d3-a456-426614174000";

#[test]
fn alur_media_thumbnail() {
    // Key thumbnail lengkap menghasilkan target varian 640 lama.
    let key = format!("thumbnail/{UUID36}.png");
    assert!(key_thumbnail_valid(&key));
    assert_eq!(
        thumbnail_target(&key).expect("target"),
        format!("thumbnail/{UUID36}_640.webp")
    );
    // Antrean kosong boleh masuk.
    assert!(boleh_masuk_antrean(0));
}

#[test]
fn sukses_media_thumbnail() {
    assert_eq!(MAKS_ANTRIAN_THUMBNAIL, 10);
    assert!(boleh_masuk_antrean(MAKS_ANTRIAN_THUMBNAIL - 1));
    assert!(!boleh_masuk_antrean(MAKS_ANTRIAN_THUMBNAIL));
    assert!(!boleh_masuk_antrean(MAKS_ANTRIAN_THUMBNAIL + 5));
    // Ekstensi jpeg sah dan target tetap webp 640.
    let key = format!("thumbnail/{UUID36}.jpeg");
    assert!(key_thumbnail_valid(&key));
    assert_eq!(
        thumbnail_target(&key).expect("target"),
        format!("thumbnail/{UUID36}_640.webp")
    );
}

#[test]
fn gagal_media_thumbnail_key() {
    // Bukan prefix thumbnail.
    assert!(!key_thumbnail_valid(&format!("video/{UUID36}.png")));
    // Nama bukan UUID 36.
    assert!(!key_thumbnail_valid("thumbnail/pendek.png"));
    assert!(!key_thumbnail_valid(
        "thumbnail/123e4567-e89b-12d3-a456-42661417400Z.png"
    ));
    // Ekstensi di luar daftar lama.
    assert!(!key_thumbnail_valid(&format!("thumbnail/{UUID36}.gif")));
    assert!(!key_thumbnail_valid(&format!("thumbnail/{UUID36}")));
    assert!(thumbnail_target("tanpa-titik").is_none());
}

#[test]
fn alur_media_raw() {
    // Key gambar publik lama pada prefix whitelist lolos validasi raw.
    assert!(prefix_raw_valid("image"));
    assert!(key_raw_valid("image", "banner-640.webp"));
    assert_eq!(mime_gambar_dari_key("image/banner-640.webp"), Some("image/webp"));
}

#[test]
fn sukses_media_raw() {
    assert!(prefix_raw_valid("thumbnail"));
    assert!(prefix_raw_valid("avatar"));
    assert!(key_raw_valid("thumbnail", "sampul_640.webp"));
    assert_eq!(mime_gambar_dari_key("avatar/foto.jpg"), Some("image/jpeg"));
}

#[test]
fn gagal_media_raw() {
    assert!(!prefix_raw_valid("video"));
    assert!(!key_raw_valid("image", "a..png"));
    assert!(!key_raw_valid("image", "sub/dir.png"));
    assert!(mime_gambar_dari_key("image/x.svg").is_none());
}

#[test]
fn peringatan_media_raw_tanpa_peringatan() {
    assert!(prefix_raw_valid("image"));
    assert!(key_raw_valid("image", "x.png"));
}

#[test]
fn peringatan_media_thumbnail_raw() {
    // Whitelist raw persis lama: image/thumbnail/avatar.
    assert!(prefix_raw_valid("image"));
    assert!(prefix_raw_valid("thumbnail"));
    assert!(prefix_raw_valid("avatar"));
    assert!(!prefix_raw_valid("video"));
    assert!(!prefix_raw_valid("certificates"));
    assert!(!prefix_raw_valid("attachment"));
    assert!(!prefix_raw_valid(""));
    // Nama file lama: diawal alfanumerik, karakter terbatas, tanpa `..`.
    assert!(key_raw_valid("avatar", "abc-123_.webp"));
    assert!(!key_raw_valid("avatar", ".tersembunyi.png"));
    assert!(!key_raw_valid("avatar", "a..png"));
    assert!(!key_raw_valid("avatar", "sub/dir.png"));
    assert!(!key_raw_valid("video", "abc.mp4"));
    // MIME dari ekstensi sama dengan streamImage lama.
    assert_eq!(mime_gambar_dari_key("image/x.jpg"), Some("image/jpeg"));
    assert_eq!(mime_gambar_dari_key("image/x.jpeg"), Some("image/jpeg"));
    assert_eq!(mime_gambar_dari_key("image/x.png"), Some("image/png"));
    assert_eq!(mime_gambar_dari_key("image/x.webp"), Some("image/webp"));
    assert_eq!(mime_gambar_dari_key("image/x.gif"), Some("image/gif"));
    assert_eq!(mime_gambar_dari_key("image/x.svg"), None);
    assert_eq!(mime_gambar_dari_key("image/x.PDF"), None);
}
