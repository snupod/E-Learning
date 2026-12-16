//! Sertifikat: syarat terbit, format kode, dan antrean render (lease).

use crate::kernel::galat::{Galat, JenisGalat};

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Maksimal percobaan render sebelum berhenti dan menunggu pemeriksaan manual.
pub const MAKS_PERCOBAAN_RENDER: i64 = 5;
/// Lama sewa render dalam menit agar satu pekerjaan tidak dirender dobel.
pub const LEASE_RENDER_MENIT: i64 = 5;

/// Status antrean render sertifikat.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StatusSertifikat {
    Processing,
    Ready,
}

impl StatusSertifikat {
    pub fn as_str(&self) -> &'static str {
        match self {
            StatusSertifikat::Processing => "processing",
            StatusSertifikat::Ready => "ready",
        }
    }

    pub fn dari_str(teks: &str) -> Option<StatusSertifikat> {
        match teks {
            "processing" => Some(StatusSertifikat::Processing),
            "ready" => Some(StatusSertifikat::Ready),
            _ => None,
        }
    }
}

/// Sertifikat hanya terbit bila kursus benar-benar selesai 100%.
pub fn boleh_terbit(sudah_selesai: bool, total: i64, done: i64, percent: i64) -> Result<(), Galat> {
    if !sudah_selesai || total <= 0 || done < total || percent < 100 {
        return Err(tidak_valid(
            "Selesaikan seluruh materi, kuis, dan tugas wajib sebelum mengambil sertifikat",
        ));
    }
    Ok(())
}

/// Normalisasi kode: trim dan huruf besar.
pub fn normalisasi_kode(kode: &str) -> String {
    kode.trim().to_ascii_uppercase()
}

/// Format kode sah: LMS-XXXX-XXXX dengan segmen alfanumerik huruf besar.
pub fn kode_valid(kode: &str) -> bool {
    let kode = normalisasi_kode(kode);
    let Some(rest) = kode.strip_prefix("LMS-") else {
        return false;
    };
    let bagian: Vec<&str> = rest.split('-').collect();
    bagian.len() == 2
        && bagian
            .iter()
            .all(|seg| seg.len() == 4 && seg.bytes().all(|b| b.is_ascii_alphanumeric()))
}

/// Gabungkan dua segmen acak menjadi kode sertifikat.
pub fn format_kode(segmen_a: &str, segmen_b: &str) -> String {
    format!("LMS-{segmen_a}-{segmen_b}").to_ascii_uppercase()
}

/// Boleh diklaim untuk render: status processing, percobaan belum habis,
/// dan lease lama sudah berakhir/tidak ada.
pub fn boleh_klaim_render(status: &str, attempts: i64, lease_aktif: bool) -> bool {
    status == StatusSertifikat::Processing.as_str() && attempts < MAKS_PERCOBAAN_RENDER && !lease_aktif
}

/// Jumlah percobaan setelah satu kegagalan render.
pub fn percobaan_berikutnya(attempts: i64) -> i64 {
    attempts + 1
}

/// Masih boleh dicoba render lagi setelah sejumlah percobaan.
pub fn masih_bisa_render(attempts: i64) -> bool {
    attempts < MAKS_PERCOBAAN_RENDER
}

/// Alamat email tersamar untuk halaman verifikasi publik: dua huruf awal nama.
pub fn samarkan_email(email: &str) -> String {
    match email.split_once('@') {
        Some((nama, domain)) => {
            let awal: String = nama.chars().take(2).collect();
            format!("{awal}***@{domain}")
        }
        None => "***".to_owned(),
    }
}
