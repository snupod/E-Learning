//! Perhitungan progres belajar dan syarat menandai item selesai.

use crate::kernel::galat::{Galat, JenisGalat};

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Persen selesai: lantai(done/total*100), 0 bila total 0, maks 100.
pub fn persen_selesai(done: i64, total: i64) -> i64 {
    if total <= 0 {
        return 0;
    }
    ((done.max(0) * 100) / total).min(100)
}

/// Item materi terhitung selesai untuk progres.
/// Kuis: lulus, atau percobaan habis. Jenis lain: baris progres completed.
pub fn item_dihitung_selesai(
    jenis_item: &str,
    baris_selesai: bool,
    quiz_lulus: bool,
    quiz_percobaan: i64,
    quiz_maks_percobaan: i64,
) -> bool {
    if jenis_item == "quiz" {
        quiz_lulus || (quiz_maks_percobaan > 0 && quiz_percobaan >= quiz_maks_percobaan)
    } else {
        baris_selesai
    }
}

/// Tugas terhitung selesai untuk progres (hanya pengumpulan yang sudah dinilai).
/// MCQ: lulus, atau nilai mencapai batas lulus, atau percobaan habis.
/// Esai yang sudah dinilai selalu terhitung selesai.
pub fn tugas_dihitung_selesai(
    jenis_tugas: &str,
    sudah_dinilai: bool,
    lulus: bool,
    nilai: i64,
    batas_lulus: i64,
    percobaan_terpakai: i64,
    maks_percobaan: i64,
) -> bool {
    if !sudah_dinilai {
        return false;
    }
    if jenis_tugas == "mcq" {
        lulus || nilai >= batas_lulus || (maks_percobaan > 0 && percobaan_terpakai >= maks_percobaan)
    } else {
        true
    }
}

/// Syarat menandai item selesai secara manual.
pub fn boleh_tandai_selesai(
    jenis_item: &str,
    video_tuntas: bool,
    quiz_lulus: bool,
    quiz_percobaan_habis: bool,
) -> Result<(), Galat> {
    match jenis_item {
        "video" if !video_tuntas => Err(tidak_valid("Tonton video dari awal sampai akhir terlebih dahulu")),
        "quiz" if !quiz_lulus && !quiz_percobaan_habis => Err(tidak_valid("Selesaikan dan lulus kuis terlebih dahulu")),
        _ => Ok(()),
    }
}

/// Fakta posisi video untuk pemeriksaan urutan putar.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct FaktaPosisiVideo {
    pub position_sec: i64,
    pub elapsed_sec: i64,
    pub ada_mulai: bool,
    pub sudah_tuntas: bool,
    pub finished_flag: bool,
    pub duration_sec: Option<i64>,
}

/// Video wajib diputar berurutan dengan kecepatan normal; klaim selesai
/// wajib benar-benar sampai akhir. Item yang sudah tuntas dilewati.
pub fn periksa_posisi_video(fakta: &FaktaPosisiVideo) -> Result<(), Galat> {
    if fakta.sudah_tuntas {
        return Ok(());
    }
    if !fakta.ada_mulai || fakta.position_sec > fakta.elapsed_sec + 2 {
        return Err(tidak_valid("Video harus diputar berurutan dengan kecepatan normal"));
    }
    if fakta.finished_flag {
        let duration = fakta.duration_sec.unwrap_or(0);
        if duration <= 0 || fakta.position_sec < duration - 1 || fakta.elapsed_sec < duration - 2 {
            return Err(tidak_valid("Tonton video sampai akhir terlebih dahulu"));
        }
    }
    Ok(())
}

/// Perpindahan penanda selesai kursus (completedAt mengikuti 100%).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TransisiSelesaiKursus {
    Tetap,
    BaruSelesai,
    BatalSelesai,
}

pub fn transisi_selesai_kursus(percent: i64, total: i64, sudah_ada: bool) -> TransisiSelesaiKursus {
    if percent >= 100 && total > 0 {
        if sudah_ada {
            TransisiSelesaiKursus::Tetap
        } else {
            TransisiSelesaiKursus::BaruSelesai
        }
    } else if sudah_ada {
        TransisiSelesaiKursus::BatalSelesai
    } else {
        TransisiSelesaiKursus::Tetap
    }
}
