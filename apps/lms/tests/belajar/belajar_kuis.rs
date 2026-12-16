use app::kernel::galat::JenisGalat;
use app::modules::belajar::domain::{
    JawabanKuis, JenisSoalKuis, SoalKuis, StatusPercobaan, boleh_mencoba_baru, lulus_dari_nilai_manual, nilai_kuis,
    periksa_nilai_manual, pisahkan_jawaban, sisa_percobaan, statistik_koleksi,
};

fn mcq(kunci: i64) -> SoalKuis {
    SoalKuis {
        jenis: JenisSoalKuis::Mcq,
        answer_index: Some(kunci),
    }
}

fn esai() -> SoalKuis {
    SoalKuis {
        jenis: JenisSoalKuis::Essay,
        answer_index: None,
    }
}

#[test]
fn alur_belajar_kuis() {
    // Campuran MCQ+esai: skor MCQ dihitung, status pending, lalu dinilai manual lulus.
    let soal = vec![mcq(1), mcq(0), esai()];
    let jawaban = vec![
        JawabanKuis::Mcq(1),
        JawabanKuis::Mcq(2),
        JawabanKuis::Essay("jawaban esai".to_owned()),
    ];
    let hasil = nilai_kuis(&soal, &jawaban, 70);
    assert_eq!(hasil.score, 50); // 1 dari 2 MCQ
    assert!(!hasil.passed);
    assert_eq!(hasil.status, StatusPercobaan::Pending);
    assert!(lulus_dari_nilai_manual(85, 70));
}

#[test]
fn sukses_belajar_kuis_mcq_murni_lulus_otomatis() {
    let soal = vec![mcq(0), mcq(2), mcq(1)];
    let jawaban = vec![JawabanKuis::Mcq(0), JawabanKuis::Mcq(2), JawabanKuis::Mcq(1)];
    let hasil = nilai_kuis(&soal, &jawaban, 70);
    assert_eq!(hasil.score, 100);
    assert!(hasil.passed);
    assert_eq!(hasil.status, StatusPercobaan::Auto);
    assert_eq!(hasil.correct, 3);
    assert_eq!(sisa_percobaan(3, 1), 2);
    assert_eq!(sisa_percobaan(3, 9), 0);
}

#[test]
fn sukses_belajar_kuis_pisahkan_jawaban() {
    let jawaban = vec![
        JawabanKuis::Mcq(2),
        JawabanKuis::Essay("teks satu".to_owned()),
        JawabanKuis::Essay("teks dua".to_owned()),
    ];
    let (mcq_answers, essay_answers) = pisahkan_jawaban(&jawaban);
    assert_eq!(mcq_answers, vec![2, -1, -1]);
    assert_eq!(essay_answers, vec!["teks satu".to_owned(), "teks dua".to_owned()]);
}

#[test]
fn sukses_belajar_kuis_statistik_tanpa_pending() {
    let baris = vec![
        (StatusPercobaan::Auto, true, 90),
        (StatusPercobaan::Graded, false, 40),
        (StatusPercobaan::Pending, false, 100),
    ];
    let agg = statistik_koleksi(&baris);
    assert_eq!(agg.attempts, 2);
    assert_eq!(agg.passed, 1);
    assert_eq!(agg.pass_rate, 50);
    assert_eq!(agg.avg_score, 65);
    assert_eq!(agg.pending, 1);
}

#[test]
fn gagal_belajar_kuis_sudah_lulus_tidak_bisa_mencoba() {
    let err = boleh_mencoba_baru(true, 1, 3).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakBerizin);
    assert_eq!(err.pesan, "Kuis sudah lulus, tidak perlu mengulang");
}

#[test]
fn gagal_belajar_kuis_percobaan_habis() {
    let err = boleh_mencoba_baru(false, 3, 3).unwrap_err();
    assert_eq!(err.pesan, "Kesempatan mencoba kuis sudah habis");
    assert!(boleh_mencoba_baru(false, 2, 3).is_ok());
}

#[test]
fn gagal_belajar_kuis_nilai_manual_di_luar_rentang() {
    assert!(periksa_nilai_manual(101).is_err());
    assert!(periksa_nilai_manual(-1).is_err());
    assert!(periksa_nilai_manual(0).is_ok());
    assert!(periksa_nilai_manual(100).is_ok());
}

#[test]
fn peringatan_belajar_kuis_tanpa_peringatan() {
    // Kuis esai murni: skor otomatis 0 dan pending, bukan galat.
    let hasil = nilai_kuis(&[esai()], &[JawabanKuis::Essay("isi".to_owned())], 70);
    assert_eq!(hasil.score, 0);
    assert_eq!(hasil.mcq_total, 0);
    assert_eq!(hasil.status, StatusPercobaan::Pending);
    assert!(!hasil.passed);
}
