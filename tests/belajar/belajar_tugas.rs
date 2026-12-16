use app::kernel::galat::JenisGalat;
use app::modules::belajar::domain::{
    JawabanTugas, JenisTugas, PenempatanUtama, SoalTugas, boleh_kumpul_ulang_esai, boleh_kumpul_ulang_mcq,
    cocokkan_jawaban, kunci_lampiran_valid, nilai_tugas_mcq, penempatan_utama, periksa_nilai_tugas, periksa_tugas_baru,
    sisa_percobaan_tugas, sudah_ditempatkan,
};

fn soal_tunggal(kunci: i64) -> SoalTugas {
    SoalTugas {
        prompt: "Pilih jawaban yang benar".to_owned(),
        options: vec!["A".to_owned(), "B".to_owned(), "C".to_owned()],
        correct_index: Some(kunci),
        is_multi: false,
        correct_indexes: Vec::new(),
    }
}

fn soal_multi(kunci: Vec<i64>) -> SoalTugas {
    SoalTugas {
        prompt: "Pilih semua jawaban benar".to_owned(),
        options: vec!["A".to_owned(), "B".to_owned(), "C".to_owned(), "D".to_owned()],
        correct_index: None,
        is_multi: true,
        correct_indexes: kunci,
    }
}

#[test]
fn alur_belajar_tugas() {
    // Penempatan sub-bab menang; MCQ dinilai otomatis dan percobaan bertambah.
    assert_eq!(penempatan_utama(Some(5), Some(2)), Some(PenempatanUtama::SubBab(5)));
    assert_eq!(penempatan_utama(None, Some(2)), Some(PenempatanUtama::Bab(2)));
    assert!(!sudah_ditempatkan(None, None));
    let soal = vec![soal_tunggal(1), soal_multi(vec![0, 2])];
    let jawaban = vec![JawabanTugas::Tunggal(1), JawabanTugas::Jamak(vec![2, 0])];
    let hasil = nilai_tugas_mcq(&soal, &jawaban, 100, 70);
    assert_eq!(hasil.correct, 2);
    assert_eq!(hasil.score, 100);
    assert!(hasil.passed);
}

#[test]
fn sukses_belajar_tugas_nilai_mcq_diskala() {
    let soal = vec![soal_tunggal(0), soal_tunggal(1), soal_tunggal(2)];
    let jawaban = vec![
        JawabanTugas::Tunggal(0),
        JawabanTugas::Tunggal(1),
        JawabanTugas::Tunggal(0),
    ];
    let hasil = nilai_tugas_mcq(&soal, &jawaban, 90, 70);
    assert_eq!(hasil.score, 60); // 2/3 * 90
    assert!(!hasil.passed);
    assert_eq!(sisa_percobaan_tugas(3, 1), 2);
}

#[test]
fn sukses_belajar_tugas_percobaan_tak_terbatas() {
    // Maks 0 = tanpa batas: percobaan sebanyak apa pun tetap boleh.
    assert!(boleh_kumpul_ulang_mcq(false, 99, 0).is_ok());
    assert!(boleh_kumpul_ulang_esai(false).is_ok());
    assert!(kunci_lampiran_valid("attachment/tugas-1.pdf"));
}

#[test]
fn gagal_belajar_tugas_cocokkan_jawaban() {
    let multi = soal_multi(vec![0, 2]);
    // Sebagian saja ditolak.
    assert!(!cocokkan_jawaban(&multi, Some(&JawabanTugas::Jamak(vec![0]))));
    // Duplikat ditolak.
    assert!(!cocokkan_jawaban(&multi, Some(&JawabanTugas::Jamak(vec![0, 0]))));
    // Bentuk salah untuk jenis soal ditolak.
    assert!(!cocokkan_jawaban(&multi, Some(&JawabanTugas::Tunggal(0))));
    assert!(!cocokkan_jawaban(&soal_tunggal(1), Some(&JawabanTugas::Jamak(vec![1]))));
    assert!(!cocokkan_jawaban(&soal_tunggal(1), None));
    assert!(cocokkan_jawaban(&soal_tunggal(1), Some(&JawabanTugas::Tunggal(1))));
}

#[test]
fn gagal_belajar_tugas_kumpul_ulang() {
    let err_lulus = boleh_kumpul_ulang_mcq(true, 1, 3).unwrap_err();
    assert_eq!(err_lulus.pesan, "Kuis pilihan ganda sudah lulus, tidak perlu mengulang");
    let err_habis = boleh_kumpul_ulang_mcq(false, 3, 3).unwrap_err();
    assert_eq!(err_habis.pesan, "Kesempatan mencoba sudah habis");
    let err_esai = boleh_kumpul_ulang_esai(true).unwrap_err();
    assert_eq!(err_esai.jenis, JenisGalat::TidakValid);
    assert_eq!(err_esai.pesan, "Tugas sudah dinilai, tidak bisa dikumpul ulang");
}

#[test]
fn gagal_belajar_tugas_nilai_melebihi_max() {
    let err = periksa_nilai_tugas(95, 90).unwrap_err();
    assert_eq!(err.pesan, "Nilai melebihi batas maksimal 90");
    assert!(periksa_nilai_tugas(90, 90).is_ok());
    assert!(periksa_nilai_tugas(-1, 90).is_err());
}

#[test]
fn gagal_belajar_tugas_konfigurasi_tidak_valid() {
    // MCQ tanpa soal.
    let err = periksa_tugas_baru(JenisTugas::Mcq, &[], 100, 70, 3).unwrap_err();
    assert_eq!(err.pesan, "Tugas pilihan ganda wajib memiliki minimal 1 soal");
    // Kunci di luar jumlah opsi.
    let mut buruk = soal_tunggal(9);
    buruk.prompt = "Pertanyaan yang cukup panjang".to_owned();
    let err2 = periksa_tugas_baru(JenisTugas::Mcq, &[buruk], 100, 70, 3).unwrap_err();
    assert_eq!(err2.pesan, "Kunci jawaban tidak valid terhadap jumlah opsi");
    // Skor maks di luar rentang.
    assert!(periksa_tugas_baru(JenisTugas::Essay, &[], 0, 70, 3).is_err());
    // Kunci lampiran tanpa awalan attachment/.
    assert!(!kunci_lampiran_valid("tugas.pdf"));
    assert!(!kunci_lampiran_valid("attachment/sub/tugas.pdf"));
}

#[test]
fn peringatan_belajar_tugas_tanpa_peringatan() {
    // Tugas esai tanpa soal dan penempatan bab: konfigurasi domain lolos.
    assert_eq!(penempatan_utama(None, Some(4)), Some(PenempatanUtama::Bab(4)));
    assert!(periksa_tugas_baru(JenisTugas::Essay, &[], 100, 70, 3).is_ok());
}
