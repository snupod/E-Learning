use app::kernel::galat::JenisGalat;
use app::modules::pengaturan::domain::halaman::{BarisHalaman, selesaikan, validasi_simpan};

#[test]
fn alur_pengaturan_halaman_simpan() {
    assert!(validasi_simpan("privasi", "Judul Baru", "<p>isi</p>").is_ok());
}

#[test]
fn sukses_pengaturan_halaman_simpan() {
    // Konten kosong sah di lapisan simpan (bawaan lama `''`); tampil jatuh ke bawaan.
    assert!(validasi_simpan("ketentuan", "Judul", "").is_ok());
}

#[test]
fn gagal_pengaturan_halaman_simpan_judul_kosong() {
    let galat = validasi_simpan("privasi", "   ", "isi").expect_err("harus gagal");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
}

#[test]
fn gagal_pengaturan_halaman_simpan_slug_tak_resmi() {
    assert!(validasi_simpan("promo", "Judul", "isi").is_err());
}

#[test]
fn gagal_pengaturan_halaman_simpan_judul_kepanjangan() {
    let judul = "a".repeat(161);
    assert!(validasi_simpan("privasi", &judul, "isi").is_err());
}

#[test]
fn peringatan_pengaturan_halaman_simpan_konten_kosong_jatuh_ke_bawaan() {
    let baris = BarisHalaman {
        id: "9".to_owned(),
        slug: "tentang-kami".to_owned(),
        judul: "Tentang Kami (baru)".to_owned(),
        konten: String::new(),
    };
    let tampil = selesaikan("tentang-kami", Some(&baris)).expect("slug resmi");
    assert_eq!(tampil.judul, "Tentang Kami (baru)");
    assert!(tampil.konten.contains("Ekosistem Terintegrasi"));
}
