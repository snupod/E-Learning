use app::kernel::galat::JenisGalat;
use app::modules::media::domain::media::{
    JenisMedia, KEBIJAKAN, TTL_PLAYBACK_DTK, TTL_UNGGAH_DTK, boleh_presign, ekstensi_dari, kebijakan, pola_key,
    ukuran_nyata_sah, validasi_presign,
};
use app::modules::media::models::JenisMedia as JenisModel;

const MB: u64 = 1024 * 1024;

#[test]
fn alur_media_presign() {
    // Mentor unggah video MP4 sebesar batas: siap dengan ekstensi kanonis.
    let siap =
        validasi_presign("mentor", JenisMedia::Video, "kuliah.mp4", "video/mp4", 600 * MB).expect("video mentor sah");
    assert_eq!(siap.jenis, JenisMedia::Video);
    assert_eq!(siap.ekstensi, "mp4");
    // Pola key lama: <kind>/<uuid>.<ext>
    let key = pola_key(siap.jenis, "123e4567-e89b-12d3-a456-426614174000", &siap.ekstensi);
    assert_eq!(key, "video/123e4567-e89b-12d3-a456-426614174000.mp4");
    // TTL bawaan lama.
    assert_eq!(TTL_UNGGAH_DTK, 900);
    assert_eq!(TTL_PLAYBACK_DTK, 3600);
}

#[test]
fn sukses_media_presign() {
    // Siswa hanya avatar dan attachment.
    assert!(boleh_presign("student", JenisMedia::Avatar));
    assert!(boleh_presign("student", JenisMedia::Attachment));
    assert!(!boleh_presign("student", JenisMedia::Video));
    assert!(!boleh_presign("student", JenisMedia::Thumbnail));
    assert!(!boleh_presign("student", JenisMedia::Material));
    assert!(!boleh_presign("student", JenisMedia::Image));
    // Mentor/admin semua jenis unggah.
    for jenis in [
        JenisMedia::Video,
        JenisMedia::Thumbnail,
        JenisMedia::Avatar,
        JenisMedia::Material,
        JenisMedia::Image,
        JenisMedia::Attachment,
    ] {
        assert!(boleh_presign("mentor", jenis), "{jenis:?}");
        assert!(boleh_presign("admin", jenis), "{jenis:?}");
    }
    // Certificates tidak pernah lewat presign pengguna.
    assert!(!boleh_presign("admin", JenisMedia::Certificates));
    assert!(!boleh_presign("mentor", JenisMedia::Certificates));
    // Peran asing ditolak.
    assert!(!boleh_presign("guest", JenisMedia::Avatar));
    // Kebijakan ukuran sama persis dengan tabel lama.
    let batas: Vec<(JenisMedia, u64)> = KEBIJAKAN.iter().map(|k| (k.jenis, k.maks_bytes)).collect();
    assert_eq!(
        batas,
        vec![
            (JenisMedia::Video, 600 * MB),
            (JenisMedia::Thumbnail, 5 * MB),
            (JenisMedia::Avatar, 2 * MB),
            (JenisMedia::Material, 30 * MB),
            (JenisMedia::Image, 5 * MB),
            (JenisMedia::Attachment, 20 * MB),
        ]
    );
    assert!(kebijakan(JenisMedia::Certificates).is_none());
    // Ekstensi: jpeg menjadi jpg; ejaan bermacam tetap dikenali.
    let ext = ekstensi_dari("Foto.JPEG", JenisMedia::Thumbnail).expect("jpeg sah");
    assert_eq!(ext, "jpg");
    assert_eq!(
        ekstensi_dari("arsip.ZIP", JenisMedia::Material).expect("zip sah"),
        "zip"
    );
    // Ukuran nyata sah mengikuti kebijakan (certificates longgar).
    assert!(ukuran_nyata_sah(JenisMedia::Avatar, 2 * MB));
    assert!(!ukuran_nyata_sah(JenisMedia::Avatar, 2 * MB + 1));
    assert!(!ukuran_nyata_sah(JenisMedia::Video, 0));
    assert!(ukuran_nyata_sah(JenisMedia::Certificates, 12345));
    // Enum model dan domain menulis teks yang sama.
    for jenis in [
        JenisMedia::Video,
        JenisMedia::Thumbnail,
        JenisMedia::Avatar,
        JenisMedia::Material,
        JenisMedia::Image,
        JenisMedia::Attachment,
        JenisMedia::Certificates,
    ] {
        let model = JenisModel::from_domain(jenis);
        assert_eq!(model.sebagai_str(), jenis.sebagai_str(), "{jenis:?}");
        assert_eq!(
            serde_json::to_string(&model).expect("enum serializable"),
            format!("\"{}\"", jenis.sebagai_str())
        );
    }
}

#[test]
fn gagal_media_presign_siswa_video() {
    let galat = validasi_presign("student", JenisMedia::Video, "a.mp4", "video/mp4", 1000)
        .expect_err("siswa tidak boleh video");
    assert_eq!(galat.jenis, JenisGalat::TidakBerizin);
    assert_eq!(galat.pesan, "Hanya mentor atau admin yang boleh unggah media course");
}

#[test]
fn gagal_media_presign_mime_dan_ukuran() {
    // MIME di luar daftar jenis.
    let galat =
        validasi_presign("mentor", JenisMedia::Avatar, "a.gif", "image/gif", 1000).expect_err("gif bukan mime avatar");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
    assert!(galat.pesan.contains("image/gif"));
    // Melebihi batas jenis.
    let galat =
        validasi_presign("mentor", JenisMedia::Avatar, "a.png", "image/png", 2 * MB + 1).expect_err("avatar kebesaran");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
    assert_eq!(galat.pesan, "Ukuran maksimal avatar adalah 2 MB");
    // Koleksi video tepat batas yang sama dengan skema lama (600MB) boleh.
    assert!(validasi_presign("admin", JenisMedia::Video, "a.mp4", "video/mp4", 600 * MB).is_ok());
    // Ukuran nol ditolak.
    let galat = validasi_presign("mentor", JenisMedia::Image, "a.png", "image/png", 0).expect_err("ukuran nol");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
}

#[test]
fn gagal_media_presign_ekstensi() {
    // MIME sah tetapi ekstensi nama berkas tidak termasuk MIME jenis itu.
    let galat =
        validasi_presign("mentor", JenisMedia::Video, "kuliah.avi", "video/mp4", 1000).expect_err("avi tidak dikenal");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
    assert_eq!(galat.pesan, "Ekstensi file tidak dikenali");
    // Nama tanpa ekstensi sama.
    assert!(validasi_presign("mentor", JenisMedia::Image, "tanpaekstensi", "image/png", 10).is_err());
}

#[test]
fn peringatan_media_presign_tanpa_peringatan() {
    // Presign sah tidak menghasilkan peringatan: validasi murni Ok.
    let siap = validasi_presign(
        "student",
        JenisMedia::Attachment,
        "tugas.pdf",
        "application/pdf",
        5 * MB,
    )
    .expect("siswa attachment sah");
    assert_eq!(siap.ekstensi, "pdf");
}
