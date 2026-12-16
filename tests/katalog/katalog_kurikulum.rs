use app::modules::katalog::domain::{
    JenisLecture, JenisSoal, SoalBaru, TemplateSertifikat, harga_valid, periksa_isi_lecture, periksa_kuis,
    periksa_poin, periksa_template, urutan_baru,
};

fn soal_mcq() -> SoalBaru {
    SoalBaru {
        prompt: "Apa itu kepemilikan di Rust?".to_owned(),
        jenis: JenisSoal::Mcq,
        opsi: vec!["Ya".to_owned(), "Tidak".to_owned()],
        indeks_jawaban: Some(0),
    }
}

#[test]
fn alur_katalog_kurikulum() {
    assert_eq!(urutan_baru(3, None), 3);
    assert!(periksa_isi_lecture(JenisLecture::Video, None, "video/abc.mp4", "").is_ok());
    assert!(periksa_kuis(70, 3, &[soal_mcq()]).is_ok());
}

#[test]
fn sukses_katalog_kurikulum_urutan_diminta_dan_harga() {
    assert_eq!(urutan_baru(3, Some(0)), 0);
    assert!(harga_valid(0).is_ok());
    assert!(harga_valid(1000).is_ok());
    assert!(periksa_poin(&["Paham Rust".to_owned()], 12, 120, "yang dipelajari").is_ok());
}

#[test]
fn gagal_katalog_kurikulum_video_tanpa_kunci() {
    let err = periksa_isi_lecture(JenisLecture::Video, None, "", "").unwrap_err();
    assert_eq!(err.pesan, "Video wajib punya videoKey hasil presign upload");
}

#[test]
fn gagal_katalog_kurikulum_artikel_tanpa_isi() {
    assert!(periksa_isi_lecture(JenisLecture::Article, Some(""), "", "").is_err());
    assert!(periksa_isi_lecture(JenisLecture::File, None, "", "").is_err());
}

#[test]
fn gagal_katalog_kurikulum_harga_di_bawah_seribu() {
    let err = harga_valid(500).unwrap_err();
    assert!(err.pesan.contains("Rp1.000"));
    assert!(harga_valid(10_000_001).is_err());
}

#[test]
fn gagal_katalog_kurikulum_kuis_indeks_jawaban_melebihi_opsi() {
    let mut soal = soal_mcq();
    soal.indeks_jawaban = Some(2);
    assert!(periksa_kuis(70, 3, &[soal]).is_err());
    assert!(periksa_kuis(70, 3, &[]).is_err());
    assert!(periksa_kuis(5, 3, &[soal_mcq()]).is_err());
}

#[test]
fn gagal_katalog_kurikulum_template_posisi_melebihi_seratus() {
    let template = TemplateSertifikat {
        image_key: "image/sertifikat.png".to_owned(),
        nama_x: 101.0,
        nama_y: 50.0,
        kode_x: 50.0,
        kode_y: 50.0,
        nama_font_size: None,
        kode_font_size: None,
    };
    assert!(periksa_template(&template).is_err());
}

#[test]
fn peringatan_katalog_kurikulum_tanpa_peringatan() {
    // Discussion tidak wajib isi apa pun.
    assert!(periksa_isi_lecture(JenisLecture::Discussion, None, "", "").is_ok());
}
