use app::modules::media::domain::media::{JenisMedia, KonteksPlayback, boleh_playback, key_playback_valid};

fn konteks(jenis: Option<JenisMedia>, peran: &str) -> KonteksPlayback {
    KonteksPlayback {
        jenis,
        peran: peran.to_owned(),
        ..Default::default()
    }
}

#[test]
fn alur_media_playback() {
    // Peserta terdaftar menonton video lecture course-nya.
    let mut k = konteks(Some(JenisMedia::Video), "student");
    k.terdaftar = true;
    assert!(boleh_playback(&k));
    // Tanpa pendaftaran ditolak.
    let k2 = konteks(Some(JenisMedia::Video), "student");
    assert!(!boleh_playback(&k2));
}

#[test]
fn sukses_media_playback() {
    // Admin paritas lama: selalu boleh, bahkan prefix tak dikenal.
    assert!(boleh_playback(&konteks(None, "admin")));
    assert!(boleh_playback(&konteks(Some(JenisMedia::Attachment), "admin")));
    // Gambar publik bagi siapa pun yang masuk (peran apa pun).
    for jenis in [JenisMedia::Avatar, JenisMedia::Thumbnail, JenisMedia::Image] {
        assert!(boleh_playback(&konteks(Some(jenis), "student")), "{jenis:?}");
        assert!(boleh_playback(&konteks(Some(jenis), "mentor")), "{jenis:?}");
    }
    // Video/material lecture: pemilik course atau terdaftar.
    let mut pemilik = konteks(Some(JenisMedia::Material), "mentor");
    pemilik.pemilik_course = true;
    assert!(boleh_playback(&pemilik));
    let mut terdaftar = konteks(Some(JenisMedia::Material), "student");
    terdaftar.terdaftar = true;
    assert!(boleh_playback(&terdaftar));
    // Video promo: pemilik course atau course published (publik).
    let mut promo_terbit = konteks(Some(JenisMedia::Video), "student");
    promo_terbit.promo = true;
    promo_terbit.course_published = true;
    assert!(boleh_playback(&promo_terbit));
    let mut promo_pemilik = konteks(Some(JenisMedia::Video), "mentor");
    promo_pemilik.promo = true;
    promo_pemilik.pemilik_course = true;
    assert!(boleh_playback(&promo_pemilik));
    // Certificates: pemilik sertifikat atau mentor course.
    let mut sertifikat = konteks(Some(JenisMedia::Certificates), "student");
    sertifikat.pemilik_sertifikat = true;
    assert!(boleh_playback(&sertifikat));
    let mut sertifikat_mentor = konteks(Some(JenisMedia::Certificates), "mentor");
    sertifikat_mentor.pemilik_course = true;
    assert!(boleh_playback(&sertifikat_mentor));
    // Attachment: pemilik lampiran (submission) atau mentor course.
    let mut lampiran = konteks(Some(JenisMedia::Attachment), "student");
    lampiran.pemilik_lampiran = true;
    assert!(boleh_playback(&lampiran));
    let mut lampiran_mentor = konteks(Some(JenisMedia::Attachment), "mentor");
    lampiran_mentor.pemilik_course = true;
    assert!(boleh_playback(&lampiran_mentor));
}

#[test]
fn gagal_media_playback_tanpa_relasi() {
    // Non-admin tanpa relasi: semua jenis terkunci kecuali gambar publik.
    for jenis in [
        JenisMedia::Video,
        JenisMedia::Material,
        JenisMedia::Certificates,
        JenisMedia::Attachment,
    ] {
        assert!(!boleh_playback(&konteks(Some(jenis), "student")), "{jenis:?}");
        assert!(!boleh_playback(&konteks(Some(jenis), "mentor")), "{jenis:?}");
    }
    // Prefix tak dikenal untuk non-admin selalu ditolak.
    assert!(!boleh_playback(&konteks(None, "student")));
    assert!(!boleh_playback(&konteks(None, "mentor")));
}

#[test]
fn gagal_media_playback_relasi_salah_jenis() {
    // Terdaftar saja tidak membuka sertifikat orang lain.
    let mut k = konteks(Some(JenisMedia::Certificates), "student");
    k.terdaftar = true;
    k.pemilik_media = true; // pemilik media bukan relasi sertifikat di matriks lama
    assert!(!boleh_playback(&k));
    // Enrolled saja tidak membuka attachment (cabang assignment lama tak ditiru).
    let mut k = konteks(Some(JenisMedia::Attachment), "student");
    k.terdaftar = true;
    assert!(!boleh_playback(&k));
    // Pemilik sertifikat tidak membuka video lecture.
    let mut k = konteks(Some(JenisMedia::Video), "student");
    k.pemilik_sertifikat = true;
    assert!(!boleh_playback(&k));
    // Promo yang belum published: terdaftar pun tidak cukup (bukan lecture).
    let mut k = konteks(Some(JenisMedia::Video), "student");
    k.promo = true;
    k.terdaftar = true;
    assert!(!boleh_playback(&k));
    // Lecture unpublished untuk non-terdaftar tetap terkunci walau punya lampiran orang lain.
    let mut k = konteks(Some(JenisMedia::Material), "student");
    k.pemilik_lampiran = true;
    assert!(!boleh_playback(&k));
}

#[test]
fn peringatan_media_playback_tanpa_peringatan() {
    // Key playback mengikuti regex skema lama (image sengaja di luar daftar).
    assert!(key_playback_valid("video/abc-123.mp4"));
    assert!(key_playback_valid("certificates/ABC123.pdf"));
    assert!(!key_playback_valid("image/abc.png"));
    assert!(!key_playback_valid("video/sub.diri/file.mp4"));
    assert!(!key_playback_valid("video/"));
    assert!(!key_playback_valid("asing/abc.mp4"));
    assert!(!key_playback_valid("../rahasia.pdf"));
}
