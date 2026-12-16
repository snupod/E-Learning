use app::kernel::galat::JenisGalat;
use app::modules::sosial::domain::{agregat_rating, validasi_rating};

#[test]
fn alur_sosial_ulasan() {
    assert_eq!(validasi_rating(4).unwrap(), 4);
    let (rata, jumlah) = agregat_rating(&[5, 4, 4]);
    assert_eq!(jumlah, 3);
    assert_eq!(rata, 4.3);
}

#[test]
fn sukses_sosial_ulasan_agregat() {
    assert_eq!(agregat_rating(&[]), (0.0, 0));
    assert_eq!(agregat_rating(&[5]), (5.0, 1));
    assert_eq!(agregat_rating(&[5, 5, 4]), (4.7, 3));
    assert_eq!(agregat_rating(&[1, 2]), (1.5, 2));
    // Pembulatan setengah menjauh dari nol seperti Math.round lama.
    assert_eq!(agregat_rating(&[5, 4, 4, 4]), (4.3, 4));
}

#[test]
fn gagal_sosial_ulasan_rating_di_luar_rentang() {
    let err = validasi_rating(0).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
    assert_eq!(err.pesan, "Nilai minimal 1");
    let err = validasi_rating(6).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
    assert_eq!(validasi_rating(1).unwrap(), 1);
    assert_eq!(validasi_rating(5).unwrap(), 5);
}

#[test]
fn peringatan_sosial_ulasan_tanpa_peringatan() {
    // Tidak ada jalur peringatan pada agregasi murni; daftar kosong sah.
    assert_eq!(agregat_rating(&[]), (0.0, 0));
}
