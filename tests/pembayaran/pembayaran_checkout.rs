use app::kernel::galat::JenisGalat;
use app::modules::pembayaran::domain::{buat_order_id, periksa_checkout_kursus, periksa_format_kupon};

#[test]
fn alur_pembayaran_checkout() {
    // Kursus terbit berbayar, belum terdaftar, kupon rapi: gerbang lolos
    // dan order id terbentuk dari potongan paritas lama.
    assert!(periksa_checkout_kursus(true, 150_000, false).is_ok());
    assert_eq!(periksa_format_kupon(" promo-10 ").expect("format kupon"), "PROMO-10");
    assert_eq!(
        buat_order_id(123_456_789, 987_654_321, 1_700_000_000_000),
        "lms-456789-654321-1700000000000"
    );
}

#[test]
fn sukses_pembayaran_checkout_harga_dan_kupon() {
    assert!(periksa_checkout_kursus(true, 1, false).is_ok());
    assert_eq!(periksa_format_kupon("abc").expect("3 karakter"), "ABC");
    assert_eq!(periksa_format_kupon(&"a".repeat(40)).expect("40 karakter").len(), 40);
    assert_eq!(buat_order_id(42, 7, 5), "lms-42-7-5");
}

#[test]
fn gagal_pembayaran_checkout_belum_terbit() {
    let err = periksa_checkout_kursus(false, 150_000, false).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakAda);
    assert_eq!(err.pesan, "Course tidak ditemukan");
}

#[test]
fn gagal_pembayaran_checkout_gratis() {
    let err = periksa_checkout_kursus(true, 0, false).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
    assert_eq!(err.pesan, "Course gratis, cukup enroll langsung");
}

#[test]
fn gagal_pembayaran_checkout_sudah_terdaftar() {
    let err = periksa_checkout_kursus(true, 150_000, true).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::Konflik);
    assert_eq!(err.pesan, "Anda sudah terdaftar di course ini");
}

#[test]
fn gagal_pembayaran_checkout_kupon_rusak() {
    let pendek = periksa_format_kupon("ab").unwrap_err();
    assert_eq!(pendek.pesan, "Kode kupon minimal 3 karakter");
    let panjang = periksa_format_kupon(&"a".repeat(41)).unwrap_err();
    assert_eq!(panjang.pesan, "Kode kupon maksimal 40 karakter");
    let kar = periksa_format_kupon("KODE!").unwrap_err();
    assert_eq!(kar.pesan, "Kode kupon hanya boleh huruf, angka, dan tanda hubung");
    assert_eq!(kar.jenis, JenisGalat::TidakValid);
}

#[test]
fn peringatan_pembayaran_checkout_tanpa_peringatan() {
    // Tidak ada jalur peringatan pada gerbang checkout.
    assert!(periksa_checkout_kursus(true, 99_000, false).is_ok());
}
