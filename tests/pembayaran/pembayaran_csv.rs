use app::modules::pembayaran::domain::{baris_csv, escape_csv};

#[test]
fn alur_pembayaran_csv_baris_dari_sel() {
    assert_eq!(baris_csv(&["1".to_owned(), "BCA".to_owned()]), "\"1\",\"BCA\"");
}

#[test]
fn sukses_pembayaran_csv_selalu_dikutip_dan_kutip_digandakan() {
    assert_eq!(escape_csv("a\"b"), "\"a\"\"b\"");
    assert_eq!(escape_csv("polos"), "\"polos\"");
    assert_eq!(baris_csv(&[]), "");
}
