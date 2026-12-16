use app::kernel::galat::JenisGalat;
use app::modules::sosial::domain::{boleh_akses_forum, boleh_hapus_konten, periksa_isi, urutan_hapus_turunannya};

#[test]
fn alur_sosial_diskusi() {
    // Thread siswa peserta: isi dibersihkan, turunan hapus anak-dulu.
    let isi = periksa_isi("  Halo mentor, bagaimana kabar?  ", 3, 2000).unwrap();
    assert_eq!(isi, "Halo mentor, bagaimana kabar?");
    assert!(boleh_akses_forum(false, false, true));
    let urutan = urutan_hapus_turunannya(1, &[(1, None), (2, Some(1)), (3, Some(2)), (4, Some(1))]);
    assert_eq!(urutan, vec![3, 2, 4, 1]);
}

#[test]
fn sukses_sosial_diskusi_akses_dan_hapus() {
    assert!(boleh_akses_forum(true, false, false), "admin selalu boleh");
    assert!(boleh_akses_forum(false, true, false), "pemilik course boleh");
    assert!(!boleh_akses_forum(false, false, false), "luar forum ditolak");
    assert!(boleh_hapus_konten(7, 7, false), "penulis boleh hapus");
    assert!(boleh_hapus_konten(9, 7, true), "admin boleh hapus");
    assert!(
        !boleh_hapus_konten(9, 7, false),
        "mentor pemilik course tanpa hak moderasi"
    );
}

#[test]
fn gagal_sosial_diskusi_isi_pendek() {
    let err = periksa_isi("  ab ", 3, 2000).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
    let err = periksa_isi(&"x".repeat(2001), 3, 2000).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
}

#[test]
fn gagal_sosial_diskusi_akses_ditolak() {
    assert!(!boleh_akses_forum(false, false, false));
    assert!(!boleh_hapus_konten(1, 2, false));
}

#[test]
fn peringatan_sosial_diskusi_tanpa_peringatan() {
    // Jalur diskusi murni tidak punya keadaan peringatan; urutan hapus
    // untuk akar tanpa turunan hanya akar itu sendiri.
    assert_eq!(urutan_hapus_turunannya(5, &[(5, None)]), vec![5]);
    assert_eq!(urutan_hapus_turunannya(5, &[]), vec![5]);
}
