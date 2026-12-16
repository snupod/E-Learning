//! Penilaian kuis materi: MCQ otomatis, esai menunggu, batas percobaan.

use crate::kernel::galat::{Galat, JenisGalat};

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

fn tidak_berizin(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakBerizin, pesan)
}

/// Jenis soal kuis materi.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum JenisSoalKuis {
    Mcq,
    Essay,
}

impl JenisSoalKuis {
    pub fn dari(teks: &str) -> JenisSoalKuis {
        if teks == "essay" {
            JenisSoalKuis::Essay
        } else {
            JenisSoalKuis::Mcq
        }
    }
}

/// Status percobaan kuis.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StatusPercobaan {
    Auto,
    Pending,
    Graded,
}

impl StatusPercobaan {
    pub fn as_str(&self) -> &'static str {
        match self {
            StatusPercobaan::Auto => "auto",
            StatusPercobaan::Pending => "pending",
            StatusPercobaan::Graded => "graded",
        }
    }

    pub fn dari_str(teks: &str) -> Option<StatusPercobaan> {
        match teks {
            "auto" => Some(StatusPercobaan::Auto),
            "pending" => Some(StatusPercobaan::Pending),
            "graded" => Some(StatusPercobaan::Graded),
            _ => None,
        }
    }
}

/// Satu soal kuis untuk penilaian (kunci hanya untuk MCQ).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SoalKuis {
    pub jenis: JenisSoalKuis,
    pub answer_index: Option<i64>,
}

/// Jawaban peserta per soal: indeks untuk MCQ, teks untuk esai.
#[derive(Clone, Debug, PartialEq)]
pub enum JawabanKuis {
    Mcq(i64),
    Essay(String),
}

/// Hasil penilaian otomatis satu percobaan.
#[derive(Clone, Debug, PartialEq)]
pub struct HasilKuis {
    pub score: i64,
    pub passed: bool,
    pub correct: i64,
    pub mcq_total: i64,
    pub total: i64,
    pub has_essay: bool,
    pub status: StatusPercobaan,
}

/// Nilai percobaan: skor otomatis = persentase benar dari soal MCQ saja.
/// Ada esai -> status pending, belum lulus walau skor MCQ penuh.
pub fn nilai_kuis(soal: &[SoalKuis], jawaban: &[JawabanKuis], batas_lulus: i64) -> HasilKuis {
    let mut mcq_total: i64 = 0;
    let mut correct: i64 = 0;
    let mut has_essay = false;
    for (i, s) in soal.iter().enumerate() {
        match s.jenis {
            JenisSoalKuis::Essay => has_essay = true,
            JenisSoalKuis::Mcq => {
                mcq_total += 1;
                if let Some(JawabanKuis::Mcq(pilihan)) = jawaban.get(i)
                    && Some(*pilihan) == s.answer_index
                {
                    correct += 1;
                }
            }
        }
    }
    let score = if mcq_total == 0 {
        0
    } else {
        ((correct as f64 / mcq_total as f64) * 100.0).round() as i64
    };
    let passed = !has_essay && mcq_total > 0 && score >= batas_lulus;
    HasilKuis {
        score,
        passed,
        correct,
        mcq_total,
        total: soal.len() as i64,
        has_essay,
        status: if has_essay {
            StatusPercobaan::Pending
        } else {
            StatusPercobaan::Auto
        },
    }
}

/// Pisahkan jawaban tersimpan: indeks per soal (slot esai -1) dan teks esai berurutan.
pub fn pisahkan_jawaban(jawaban: &[JawabanKuis]) -> (Vec<i64>, Vec<String>) {
    let mcq_answers = jawaban
        .iter()
        .map(|j| match j {
            JawabanKuis::Mcq(i) => *i,
            JawabanKuis::Essay(_) => -1,
        })
        .collect();
    let essay_answers = jawaban
        .iter()
        .filter_map(|j| match j {
            JawabanKuis::Essay(t) => Some(t.clone()),
            JawabanKuis::Mcq(_) => None,
        })
        .collect();
    (mcq_answers, essay_answers)
}

/// Gerbang mencoba kuis baru: sudah lulus atau percobaan habis ditolak.
pub fn boleh_mencoba_baru(sudah_lulus: bool, percobaan_terpakai: i64, maks_percobaan: i64) -> Result<(), Galat> {
    if sudah_lulus {
        return Err(tidak_berizin("Kuis sudah lulus, tidak perlu mengulang"));
    }
    if maks_percobaan > 0 && percobaan_terpakai >= maks_percobaan {
        return Err(tidak_berizin("Kesempatan mencoba kuis sudah habis"));
    }
    Ok(())
}

/// Nilai akhir dari penilaian manual (esai): 0-100, lulus mengikuti batas kuis.
pub fn periksa_nilai_manual(nilai: i64) -> Result<(), Galat> {
    if !(0..=100).contains(&nilai) {
        return Err(tidak_valid("Nilai harus antara 0 dan 100"));
    }
    Ok(())
}

pub fn lulus_dari_nilai_manual(nilai: i64, batas_lulus: i64) -> bool {
    nilai >= batas_lulus
}

/// Sisa percobaan kuis.
pub fn sisa_percobaan(maks_percobaan: i64, terpakai: i64) -> i64 {
    (maks_percobaan - terpakai).max(0)
}

/// Agregat statistik satu kuis: percobaan pending tidak dihitung sebagai attempt dinilai.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct StatistikKuis {
    pub attempts: i64,
    pub passed: i64,
    pub pass_rate: i64,
    pub avg_score: i64,
    pub pending: i64,
}

/// Hitung statistik dari daftar (status, lulus, nilai) milik satu kuis.
pub fn statistik_koleksi(baris: &[(StatusPercobaan, bool, i64)]) -> StatistikKuis {
    let mut hasil = StatistikKuis::default();
    let mut total_nilai: i64 = 0;
    for (status, lulus, nilai) in baris {
        if *status == StatusPercobaan::Pending {
            hasil.pending += 1;
            continue;
        }
        hasil.attempts += 1;
        if *lulus {
            hasil.passed += 1;
        }
        total_nilai += *nilai;
    }
    if hasil.attempts > 0 {
        hasil.pass_rate = ((hasil.passed as f64 / hasil.attempts as f64) * 100.0).round() as i64;
        hasil.avg_score = (total_nilai as f64 / hasil.attempts as f64).round() as i64;
    }
    hasil
}
