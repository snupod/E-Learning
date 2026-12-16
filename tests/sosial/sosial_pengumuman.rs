use app::modules::sosial::domain::{boleh_balas_ulasan, boleh_kelola_pengumuman, periksa_isi};

#[test]
fn alur_sosial_pengumuman() {
    assert!(boleh_kelola_pengumuman(false, true));
    let judul = periksa_isi("  Pengumuman kelas  ", 3, 160).unwrap();
    assert_eq!(judul, "Pengumuman kelas");
}

#[test]
fn sukses_sosial_pengumuman_akses() {
    assert!(boleh_kelola_pengumuman(true, false), "admin boleh");
    assert!(!boleh_kelola_pengumuman(false, false), "bukan pemilik ditolak");
    assert!(boleh_balas_ulasan(false, true));
    assert!(boleh_balas_ulasan(true, false));
    assert!(!boleh_balas_ulasan(false, false));
}

#[test]
fn gagal_sosial_pengumuman_isi_kurang() {
    assert!(periksa_isi("ab", 3, 160).is_err());
    assert!(periksa_isi("isi", 5, 5000).is_err(), "isi pengumuman minimal 5");
}

#[test]
fn peringatan_sosial_pengumuman_tanpa_peringatan() {
    assert!(periksa_isi("Lima!", 5, 5000).is_ok());
}
