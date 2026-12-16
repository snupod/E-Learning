use app::modules::pembayaran::domain::{
    StatusPayout, baris_csv, boleh_diproses, escape_csv, periksa_pembuatan_payout, periksa_penolakan_payout,
};

#[test]
fn alur_pembayaran_payout() {
    assert_eq!(
        periksa_pembuatan_payout(250_000, " BCA 123456789 a.n. Budi ").expect("valid"),
        "BCA 123456789 a.n. Budi"
    );
    assert!(boleh_diproses(StatusPayout::Pending));
    assert_eq!(baris_csv(&["1".to_owned(), "BCA".to_owned()]), "\"1\",\"BCA\"");
}

#[test]
fn sukses_pembayaran_payout_validasi_lolos() {
    assert!(periksa_pembuatan_payout(1_000, "BCA 12345").is_ok());
    assert_eq!(
        periksa_penolakan_payout("  rekening tidak cocok  ").expect("alasan"),
        "rekening tidak cocok"
    );
    assert_eq!(escape_csv("a\"b"), "\"a\"\"b\"");
    assert_eq!(escape_csv("polos"), "\"polos\"");
}

#[test]
fn gagal_pembayaran_payout_di_bawah_minimum() {
    let err = periksa_pembuatan_payout(999, "BCA 12345 Budi").unwrap_err();
    assert_eq!(err.pesan, "Minimal pencatatan Rp 1.000");
    let bank = periksa_pembuatan_payout(5_000, "BCA").unwrap_err();
    assert_eq!(bank.pesan, "Isi nama bank, nomor rekening, dan nama pemilik");
}

#[test]
fn gagal_pembayaran_payout_sudah_diproses() {
    assert!(!boleh_diproses(StatusPayout::Paid));
    assert!(!boleh_diproses(StatusPayout::Rejected));
    let err = periksa_penolakan_payout("oke").unwrap_err();
    assert_eq!(err.pesan, "Alasan penolakan minimal 5 karakter");
    let panjang = periksa_penolakan_payout(&"x".repeat(301)).unwrap_err();
    assert_eq!(panjang.pesan, "Alasan penolakan maksimal 300 karakter");
}

#[test]
fn peringatan_pembayaran_payout_tanpa_peringatan() {
    // Nominal persis minimum diterima tanpa jalur peringatan.
    assert!(periksa_pembuatan_payout(1_000, "BCA 12345 Budi").is_ok());
    assert!(boleh_diproses(StatusPayout::dari_str("pending").expect("pending")));
}
