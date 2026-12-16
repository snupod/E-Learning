use app::kernel::galat::JenisGalat;
use app::modules::pengaturan::domain::audit::{AuditMasuk, siapkan, validasi};

fn masuk(aktor: &str) -> AuditMasuk {
    AuditMasuk {
        aktor_id: aktor.to_owned(),
        peran: " admin ".to_owned(),
        aksi: " page.upsert ".to_owned(),
        tipe_target: " page ".to_owned(),
        id_target: " privasi ".to_owned(),
    }
}

#[test]
fn alur_pengaturan_audit_catat() {
    let siap = siapkan(&masuk("42"));
    assert_eq!(siap.aktor_id, Some(42));
    assert_eq!(siap.peran, "admin");
    assert_eq!(siap.aksi, "page.upsert");
    assert_eq!(siap.tipe_target.as_deref(), Some("page"));
    assert_eq!(siap.id_target.as_deref(), Some("privasi"));
}

#[test]
fn sukses_pengaturan_audit_catat() {
    assert!(validasi(&masuk("")).is_ok());
    assert_eq!(siapkan(&masuk(" 7 ")).aktor_id, Some(7));
}

#[test]
fn gagal_pengaturan_audit_catat_aksi_kosong() {
    let mut m = masuk("1");
    m.aksi = "  ".to_owned();
    let galat = validasi(&m).expect_err("harus gagal");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
}

#[test]
fn peringatan_pengaturan_audit_catat_sentinel_kosong_jadi_null() {
    let mut m = masuk("");
    m.tipe_target = String::new();
    m.id_target = "  ".to_owned();
    let siap = siapkan(&m);
    assert_eq!(siap.aktor_id, None);
    assert_eq!(siap.tipe_target, None);
    assert_eq!(siap.id_target, None);
    // Id aktor lama non-angka juga menjadi NULL (kolom numerik).
    assert_eq!(siapkan(&masuk("bukan-angka")).aktor_id, None);
}
