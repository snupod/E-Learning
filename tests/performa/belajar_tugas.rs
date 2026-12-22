use std::time::{Duration, Instant};

use app::modules::belajar::domain::{JawabanTugas, JenisTugas, SoalTugas, nilai_tugas_mcq, periksa_tugas_baru};
use app::testing::performa::periksa;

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
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_belajar_tugas() {
    let soal: Vec<SoalTugas> = (0..50)
        .map(|i| {
            if i % 2 == 0 {
                soal_tunggal(i % 3)
            } else {
                soal_multi(vec![0, 2])
            }
        })
        .collect();
    let jawaban: Vec<JawabanTugas> = (0..50)
        .map(|i| {
            if i % 2 == 0 {
                JawabanTugas::Tunggal(i % 3)
            } else {
                JawabanTugas::Jamak(vec![2, 0])
            }
        })
        .collect();
    let mulai = Instant::now();

    for _ in 0..10_000 {
        let hasil = nilai_tugas_mcq(&soal, &jawaban, 100, 70);
        assert_eq!(hasil.total, 50);
        assert!(hasil.passed);
    }
    assert!(periksa_tugas_baru(JenisTugas::Mcq, &soal, 100, 70, 3).is_ok());

    periksa("belajar_tugas", Duration::from_secs(5), mulai.elapsed());
}
