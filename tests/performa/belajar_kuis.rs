use std::time::{Duration, Instant};

use app::modules::belajar::domain::{
    JawabanKuis, JenisSoalKuis, SoalKuis, StatusPercobaan, nilai_kuis, pisahkan_jawaban, statistik_koleksi,
};
use app::testing::performa::periksa;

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
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_belajar_kuis() {
    let soal: Vec<SoalKuis> = (0..50)
        .map(|i| if i % 5 == 0 { esai() } else { mcq(i as i64 % 4) })
        .collect();
    let jawaban: Vec<JawabanKuis> = soal
        .iter()
        .enumerate()
        .map(|(i, s)| match s.jenis {
            JenisSoalKuis::Mcq => JawabanKuis::Mcq(i as i64 % 4),
            JenisSoalKuis::Essay => JawabanKuis::Essay("jawaban esai".to_owned()),
        })
        .collect();
    let baris: Vec<(StatusPercobaan, bool, i64)> = (0..10_000)
        .map(|i| match i % 3 {
            0 => (StatusPercobaan::Auto, i % 2 == 0, i % 100),
            1 => (StatusPercobaan::Pending, false, 100),
            _ => (StatusPercobaan::Graded, i % 2 == 0, i % 100),
        })
        .collect();
    let mulai = Instant::now();

    for _ in 0..10_000 {
        let hasil = nilai_kuis(&soal, &jawaban, 70);
        assert_eq!(hasil.total, 50);
        assert_eq!(hasil.status, StatusPercobaan::Pending);
        let (mcq_answers, essay_answers) = pisahkan_jawaban(&jawaban);
        assert_eq!(mcq_answers.len(), 50);
        assert_eq!(essay_answers.len(), 10);
    }
    for _ in 0..100 {
        let statistik = statistik_koleksi(&baris);
        assert!(statistik.attempts > 0);
    }

    periksa("belajar_kuis", Duration::from_secs(5), mulai.elapsed());
}
