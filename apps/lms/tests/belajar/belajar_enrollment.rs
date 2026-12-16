use app::kernel::galat::JenisGalat;
use app::modules::belajar::domain::{SumberEnrollment, pemilik_atau_admin, periksa_enroll_baru, periksa_grant_manual};

#[test]
fn alur_belajar_enrollment() {
    // Siswa biasa enroll kursus gratis terbit, lalu grant admin untuk kursus berbayar.
    assert!(pemilik_atau_admin(false, 7, 7)); // pemilik sendiri bebas gerbang
    assert!(periksa_enroll_baru(true, false, false, 0, SumberEnrollment::Free).is_ok());
    assert!(periksa_enroll_baru(true, false, false, 250_000, SumberEnrollment::Purchased).is_ok());
    assert!(periksa_grant_manual(true).is_ok());
}

#[test]
fn sukses_belajar_enrollment_pemilik_bebas_draft_berbayar() {
    assert!(pemilik_atau_admin(false, 9, 9));
    assert!(pemilik_atau_admin(true, 9, 3)); // admin bebas walau bukan pemilik
    assert!(periksa_enroll_baru(false, true, false, 250_000, SumberEnrollment::Free).is_ok());
}

#[test]
fn gagal_belajar_enrollment_belum_terbit() {
    let err = periksa_enroll_baru(false, false, false, 0, SumberEnrollment::Free).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
    assert_eq!(err.pesan, "Course belum terbit");
    let err_grant = periksa_grant_manual(false).unwrap_err();
    assert_eq!(err_grant.pesan, "Course belum terbit");
}

#[test]
fn gagal_belajar_enrollment_sudah_terdaftar() {
    let err = periksa_enroll_baru(true, false, true, 0, SumberEnrollment::Free).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::Konflik);
    assert_eq!(err.pesan, "Anda sudah terdaftar di course ini");
}

#[test]
fn gagal_belajar_enrollment_berbayar_belum_dibayar() {
    let err = periksa_enroll_baru(true, false, false, 100_000, SumberEnrollment::Free).unwrap_err();
    assert_eq!(err.pesan, "Course berbayar, selesaikan pembayaran terlebih dahulu");
    // Sumber manual (grant) lolos gerbang berbayar.
    assert!(periksa_enroll_baru(true, false, false, 100_000, SumberEnrollment::Manual).is_ok());
}

#[test]
fn peringatan_belajar_enrollment_tanpa_peringatan() {
    // Kursus gratis terbit untuk siswa baru: tidak ada kasus peringatan di domain ini.
    assert!(periksa_enroll_baru(true, false, false, 0, SumberEnrollment::Free).is_ok());
    assert!(!pemilik_atau_admin(false, 7, 8));
}
