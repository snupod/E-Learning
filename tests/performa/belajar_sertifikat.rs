use std::time::{Duration, Instant};

use app::modules::belajar::domain::{
    DataSertifikatPdf, format_kode, kode_valid, kunci_pdf_sertifikat, normalisasi_kode, render_pdf_sertifikat,
    samarkan_email,
};
use app::testing::performa::periksa;

fn data() -> DataSertifikatPdf {
    DataSertifikatPdf {
        kode: "LMS-AB12-CD34".to_owned(),
        nama_penerima: "Siswa (Performa)".to_owned(),
        judul_kursus: "Kursus Rust Performa".to_owned(),
        nama_mentor: "Mentor Performa".to_owned(),
        peran_mentor: "Ketua Program".to_owned(),
        platform: "LMS Medroid".to_owned(),
        tanggal_terbit: "2026-12-22T03:00:00Z".to_owned(),
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_belajar_sertifikat() {
    let data = data();
    let mulai = Instant::now();

    for _ in 0..500 {
        let pdf = render_pdf_sertifikat(&data);
        assert!(pdf.starts_with(b"%PDF-1.4"));
        assert!(pdf.ends_with(b"%%EOF\n"));
    }
    for i in 0..100_000u32 {
        let kode = format_kode(&format!("{:04x}", i % 0x10000), "cd34");
        assert!(kode_valid(&kode));
        assert_eq!(normalisasi_kode(&kode), kode);
        assert!(kunci_pdf_sertifikat(&kode).starts_with("certificates/"));
    }
    assert_eq!(samarkan_email("budi.santoso@mail.id"), "bu***@mail.id");

    periksa("belajar_sertifikat", Duration::from_secs(5), mulai.elapsed());
}
