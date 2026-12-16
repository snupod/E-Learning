use app::modules::katalog::domain::{FaktaKelengkapan, FaktaKursus, FaktaLecture, JenisLecture, hitung_kelengkapan};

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

fn kurikulum_penuh() -> FaktaKelengkapan {
    FaktaKelengkapan {
        jumlah_section: 1,
        lectures: vec![
            FaktaLecture {
                jenis: JenisLecture::Video,
                video_terisi: true,
                ..Default::default()
            },
            FaktaLecture {
                jenis: JenisLecture::Quiz,
                soal_terisi: true,
                ..Default::default()
            },
        ],
        ada_tugas_mcq_bermuat: false,
    }
}

#[test]
fn alur_katalog_kelengkapan() {
    let hasil = hitung_kelengkapan(&fakta_penuh(), &kurikulum_penuh());
    assert_eq!(hasil.items.len(), 5);
    assert!(hasil.siap);
    assert!(hasil.items.iter().all(|i| i.selesai));
}

#[test]
fn sukses_katalog_kelengkapan_tugas_mcq_menggantikan_kuis() {
    let mut kurikulum = kurikulum_penuh();
    kurikulum.lectures.retain(|l| l.jenis != JenisLecture::Quiz);
    kurikulum.ada_tugas_mcq_bermuat = true;
    let hasil = hitung_kelengkapan(&fakta_penuh(), &kurikulum);
    assert!(hasil.items.iter().find(|i| i.kunci == "quiz").unwrap().selesai);
    assert!(hasil.siap);
}

#[test]
fn gagal_katalog_kelengkapan_deskripsi_kurang() {
    let mut fakta = fakta_penuh();
    fakta.deskripsi = "pendek".to_owned();
    let hasil = hitung_kelengkapan(&fakta, &kurikulum_penuh());
    assert!(!hasil.siap);
    assert!(!hasil.items.iter().find(|i| i.kunci == "description").unwrap().selesai);
}

#[test]
fn gagal_katalog_kelengkapan_tanpa_thumbnail() {
    let mut fakta = fakta_penuh();
    fakta.thumbnail_terisi = false;
    let hasil = hitung_kelengkapan(&fakta, &kurikulum_penuh());
    assert!(!hasil.items.iter().find(|i| i.kunci == "detail").unwrap().selesai);
}

#[test]
fn peringatan_katalog_kelengkapan_tanpa_peringatan() {
    let hasil = hitung_kelengkapan(&FaktaKursus::default(), &FaktaKelengkapan::default());
    assert!(!hasil.siap);
    assert!(hasil.items.iter().all(|i| !i.selesai));
}
