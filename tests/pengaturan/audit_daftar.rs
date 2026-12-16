use app::modules::pengaturan::domain::audit::halaman_daftar;

#[test]
fn alur_pengaturan_audit_daftar() {
    assert_eq!(halaman_daftar(Some(2), Some(10)), (2, 10));
}

#[test]
fn sukses_pengaturan_audit_daftar() {
    assert_eq!(halaman_daftar(None, None), (1, 50));
}

#[test]
fn gagal_pengaturan_audit_daftar_nol_diklem() {
    // Nol bukan halaman/limit yang sah; keduanya diklem ke batas bawah lama.
    assert_eq!(halaman_daftar(Some(0), Some(0)), (1, 1));
}

#[test]
fn peringatan_pengaturan_audit_daftar_batas_diklem() {
    assert_eq!(halaman_daftar(Some(9999), Some(500)), (500, 100));
}
