//! Tugas kursus: penempatan, penilaian MCQ otomatis, batas percobaan, grade manual.

use std::collections::HashSet;

use crate::kernel::galat::{Galat, JenisGalat};

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Jenis tugas.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum JenisTugas {
    #[default]
    Essay,
    Mcq,
}

impl JenisTugas {
    pub const SEMUA: [JenisTugas; 2] = [JenisTugas::Essay, JenisTugas::Mcq];

    pub fn as_str(&self) -> &'static str {
        match self {
            JenisTugas::Essay => "essay",
            JenisTugas::Mcq => "mcq",
        }
    }

    pub fn dari_str(teks: &str) -> Option<JenisTugas> {
        JenisTugas::SEMUA.into_iter().find(|j| j.as_str() == teks)
    }
}

/// Penempatan utama tugas di kurikulum: sub-bab menang atas bab.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PenempatanUtama {
    SubBab(u64),
    Bab(u64),
}

pub fn penempatan_utama(sub_section_id: Option<u64>, section_id: Option<u64>) -> Option<PenempatanUtama> {
    if let Some(id) = sub_section_id {
        Some(PenempatanUtama::SubBab(id))
    } else {
        section_id.map(PenempatanUtama::Bab)
    }
}

/// Tugas hanya tampil ke siswa bila sudah ditempatkan ke bab atau sub-bab.
pub fn sudah_ditempatkan(sub_section_id: Option<u64>, section_id: Option<u64>) -> bool {
    penempatan_utama(sub_section_id, section_id).is_some()
}

/// Kunci lampiran sah: awalan attachment/ dan nama berkas polos tanpa jalur.
pub fn kunci_lampiran_valid(kunci: &str) -> bool {
    let Some(nama) = kunci.strip_prefix("attachment/") else {
        return false;
    };
    !nama.is_empty()
        && !nama.contains('/')
        && !nama.contains("..")
        && nama
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
        && nama.chars().next().is_some_and(|c| c.is_ascii_alphanumeric())
}

/// Satu soal tugas MCQ beserta kuncinya.
#[derive(Clone, Debug, PartialEq)]
pub struct SoalTugas {
    pub prompt: String,
    pub options: Vec<String>,
    pub correct_index: Option<i64>,
    pub is_multi: bool,
    pub correct_indexes: Vec<i64>,
}

/// Jawaban siswa per soal: angka untuk soal tunggal, array angka untuk multi.
#[derive(Clone, Debug, PartialEq)]
pub enum JawabanTugas {
    Tunggal(i64),
    Jamak(Vec<i64>),
}

/// Pencocokan himpunan persis: jenis jawaban harus cocok bentuknya dengan
/// jenis soal, tanpa duplikat, dan sama persis dengan kunci.
pub fn cocokkan_jawaban(soal: &SoalTugas, jawaban: Option<&JawabanTugas>) -> bool {
    let expected: Vec<i64> = if soal.is_multi {
        soal.correct_indexes.clone()
    } else {
        vec![soal.correct_index.unwrap_or(-1)]
    };
    let selected: Vec<i64> = match jawaban {
        Some(JawabanTugas::Tunggal(i)) if !soal.is_multi => vec![*i],
        Some(JawabanTugas::Jamak(v)) if soal.is_multi => v.clone(),
        _ => return false,
    };
    if expected.is_empty() || selected.len() != expected.len() {
        return false;
    }
    let unik: HashSet<i64> = selected.iter().copied().collect();
    unik.len() == selected.len() && selected.iter().all(|i| expected.contains(i))
}

/// Hasil penilaian otomatis tugas MCQ.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct HasilTugasMcq {
    pub correct: i64,
    pub total: i64,
    /// Nilai diskala ke max_score.
    pub score: i64,
    pub passed: bool,
}

/// Nilai tugas MCQ: benar/total * max_score (pembulatan), lulus mengikuti batas lulus.
pub fn nilai_tugas_mcq(soal: &[SoalTugas], jawaban: &[JawabanTugas], max_score: i64, pass_score: i64) -> HasilTugasMcq {
    let total = soal.len() as i64;
    let correct = soal
        .iter()
        .enumerate()
        .filter(|(i, s)| cocokkan_jawaban(s, jawaban.get(*i)))
        .count() as i64;
    let score = if total == 0 {
        0
    } else {
        ((correct as f64 / total as f64) * max_score as f64).round() as i64
    };
    HasilTugasMcq {
        correct,
        total,
        score,
        passed: score >= pass_score,
    }
}

/// Gerbang kumpul ulang MCQ: sudah lulus atau percobaan habis ditolak.
/// maks_percobaan 0 berarti tanpa batas.
pub fn boleh_kumpul_ulang_mcq(sudah_lulus: bool, percobaan_sebelumnya: i64, maks_percobaan: i64) -> Result<(), Galat> {
    if sudah_lulus {
        return Err(tidak_valid("Kuis pilihan ganda sudah lulus, tidak perlu mengulang"));
    }
    if maks_percobaan > 0 && percobaan_sebelumnya >= maks_percobaan {
        return Err(tidak_valid("Kesempatan mencoba sudah habis"));
    }
    Ok(())
}

/// Gerbang kumpul ulang esai: pengumpulan yang sudah dinilai tidak bisa diganti.
pub fn boleh_kumpul_ulang_esai(sudah_dinilai: bool) -> Result<(), Galat> {
    if sudah_dinilai {
        return Err(tidak_valid("Tugas sudah dinilai, tidak bisa dikumpul ulang"));
    }
    Ok(())
}

/// Sisa percobaan dari nilai tersimpan (maks 0 = tanpa batas di gerbang atas,
/// tetapi angka sisa mengikuti rumus lama max(0, maks - terpakai)).
pub fn sisa_percobaan_tugas(maks_percobaan: i64, terpakai: i64) -> i64 {
    (maks_percobaan - terpakai).max(0)
}

/// Nilai manual tugas tidak boleh melebihi max_score tugas.
pub fn periksa_nilai_tugas(nilai: i64, max_score: i64) -> Result<(), Galat> {
    if nilai < 0 {
        return Err(tidak_valid("Nilai tidak boleh negatif"));
    }
    if nilai > max_score {
        return Err(tidak_valid(format!("Nilai melebihi batas maksimal {max_score}")));
    }
    Ok(())
}

/// Validasi satu soal tugas MCQ dari mentor (pesan meniru skema lama).
pub fn periksa_soal_tugas(soal: &SoalTugas) -> Result<(), Galat> {
    if !(3..=500).contains(&soal.prompt.trim().chars().count()) {
        return Err(tidak_valid("Pertanyaan antara 3 dan 500 karakter"));
    }
    if !(2..=6).contains(&soal.options.len()) {
        return Err(tidak_valid("Minimal 2 opsi, maksimal 6"));
    }
    if soal
        .options
        .iter()
        .any(|o| o.trim().is_empty() || o.trim().chars().count() > 200)
    {
        return Err(tidak_valid("Opsi jawaban antara 1 dan 200 karakter"));
    }
    let valid = if soal.is_multi {
        let kunci: HashSet<i64> = soal.correct_indexes.iter().copied().collect();
        !kunci.is_empty()
            && kunci.len() == soal.correct_indexes.len()
            && soal
                .correct_indexes
                .iter()
                .all(|i| *i >= 0 && (*i as usize) < soal.options.len())
    } else {
        soal.correct_index
            .is_some_and(|i| i >= 0 && (i as usize) < soal.options.len())
    };
    if !valid {
        return Err(tidak_valid("Kunci jawaban tidak valid terhadap jumlah opsi"));
    }
    Ok(())
}

/// Validasi konfigurasi tugas baru: skor, batas lulus, percobaan, dan soal MCQ.
pub fn periksa_tugas_baru(
    jenis: JenisTugas,
    soal: &[SoalTugas],
    max_score: i64,
    pass_score: i64,
    max_attempts: i64,
) -> Result<(), Galat> {
    if !(1..=100).contains(&max_score) {
        return Err(tidak_valid("Nilai maksimal antara 1 dan 100"));
    }
    if !(0..=100).contains(&pass_score) {
        return Err(tidak_valid("Nilai lulus antara 0 dan 100"));
    }
    if !(0..=20).contains(&max_attempts) {
        return Err(tidak_valid("Maksimal percobaan antara 0 dan 20"));
    }
    if jenis == JenisTugas::Mcq {
        if soal.is_empty() {
            return Err(tidak_valid("Tugas pilihan ganda wajib memiliki minimal 1 soal"));
        }
        if soal.len() > 50 {
            return Err(tidak_valid("Maksimal 50 soal"));
        }
        for s in soal {
            periksa_soal_tugas(s)?;
        }
    }
    Ok(())
}
