//! Aturan diskusi: isi minimal/maksimal, akses forum, hak hapus, dan
//! urutan hapus balasan berturun (meniru perilaku lama `$pull` rekursif).

use crate::kernel::galat::{Galat, JenisGalat};

fn galat(jenis: JenisGalat, pesan: impl Into<String>) -> Galat {
    Galat::baru(jenis, pesan)
}

/// Potong pinggir lalu pastikan panjang dalam rentang; kembalikan teks bersih.
pub fn periksa_isi(teks: &str, minimal: usize, maksimal: usize) -> Result<String, Galat> {
    let bersih = teks.trim();
    let panjang = bersih.chars().count();
    if panjang < minimal {
        return Err(galat(JenisGalat::TidakValid, format!("Isi minimal {minimal} karakter")));
    }
    if panjang > maksimal {
        return Err(galat(
            JenisGalat::TidakValid,
            format!("Isi maksimal {maksimal} karakter"),
        ));
    }
    Ok(bersih.to_owned())
}

/// Forum course ini hanya untuk admin, pemilik course, atau peserta terdaftar.
/// Fakta peserta dipasok pemanggil dari modul belajar lewat kontrak integrasi.
pub fn boleh_akses_forum(admin: bool, pemilik_course: bool, terdaftar: bool) -> bool {
    admin || pemilik_course || terdaftar
}

/// Pengumuman course hanya untuk admin atau pemilik course.
pub fn boleh_kelola_pengumuman(admin: bool, pemilik_course: bool) -> bool {
    admin || pemilik_course
}

/// Balasan ulasan hanya untuk admin atau pemilik course.
pub fn boleh_balas_ulasan(admin: bool, pemilik_course: bool) -> bool {
    admin || pemilik_course
}

/// Hapus konten diskusi/ulasan: hanya penulisnya atau admin.
/// Mentor pemilik course tanpa hak moderasi atas konten orang lain.
pub fn boleh_hapus_konten(pelaku_id: u64, penulis_id: u64, admin: bool) -> bool {
    admin || pelaku_id == penulis_id
}

/// Urutan hapus untuk balasan akar beserta seluruh turunannya,
/// anak sebelum induknya (post-order). Input: pasangan (id, parent_id).
pub fn urutan_hapus_turunannya(akar: u64, balasan: &[(u64, Option<u64>)]) -> Vec<u64> {
    fn kunjungi(id: u64, balasan: &[(u64, Option<u64>)], hasil: &mut Vec<u64>) {
        for (anak_id, induk) in balasan {
            if *induk == Some(id) {
                kunjungi(*anak_id, balasan, hasil);
            }
        }
        hasil.push(id);
    }
    let mut hasil = Vec::new();
    kunjungi(akar, balasan, &mut hasil);
    hasil
}
