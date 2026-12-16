use std::time::{Duration, Instant};

use app::modules::katalog::domain::{FaktaKelengkapan, FaktaKursus, FaktaLecture, JenisLecture, hitung_kelengkapan};
use app::testing::performa::periksa;

fn fakta_penuh() -> FaktaKursus {
    FaktaKursus {
        judul: "Belajar Rust Dasar".to_owned(),
        ringkasan: "Ringkasan kursus yang cukup panjang".to_owned(),
        deskripsi: "d".repeat(120),
        ada_kategori: true,
        tingkat_terisi: true,
        bahasa_terisi: true,
        thumbnail_terisi: true,
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_katalog_kelengkapan() {
    let mulai = Instant::now();
    let kurikulum = FaktaKelengkapan {
        jumlah_section: 10,
        lectures: vec![
            FaktaLecture {
                jenis: JenisLecture::Article,
                isi_artikel_len: 500,
                soal_terisi: true,
                ..Default::default()
            };
            10_000
        ],
        ada_tugas_mcq_bermuat: false,
    };
    let hasil = hitung_kelengkapan(&fakta_penuh(), &kurikulum);
    assert_eq!(hasil.items.len(), 5);
    periksa("katalog_kelengkapan", Duration::from_secs(5), mulai.elapsed());
}
