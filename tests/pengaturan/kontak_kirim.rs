use app::kernel::galat::JenisGalat;
use app::modules::pengaturan::domain::kontak::{KontakMasuk, escape_html, siapkan};

fn masuk() -> KontakMasuk {
    KontakMasuk {
        nama: "  Budi Santoso ".to_owned(),
        email: "Budi@Contoh.ID".to_owned(),
        organisasi: " RS Sehat ".to_owned(),
        topik: " Bantuan kursus ".to_owned(),
        pesan: " Halo, saya butuh bantuan belajar. ".to_owned(),
    }
}

#[test]
fn alur_pengaturan_kontak_kirim() {
    let siap = siapkan(&masuk()).expect("masukan sah");
    assert_eq!(siap.nama, "Budi Santoso");
    assert_eq!(siap.organisasi, "RS Sehat");
    assert_eq!(siap.topik, "Bantuan kursus");
    assert_eq!(siap.pesan, "Halo, saya butuh bantuan belajar.");
    assert_eq!(escape_html("<b>&'\""), "&lt;b&gt;&amp;&#39;&quot;");
}

#[test]
fn sukses_pengaturan_kontak_kirim() {
    let mut m = masuk();
    m.organisasi = String::new();
    let siap = siapkan(&m).expect("organisasi kosong sah (bawaan lama)");
    assert_eq!(siap.organisasi, "");
}

#[test]
fn gagal_pengaturan_kontak_kirim_email_tidak_valid() {
    let mut m = masuk();
    m.email = "bukan-email".to_owned();
    let galat = siapkan(&m).expect_err("harus gagal");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
}

#[test]
fn gagal_pengaturan_kontak_kirim_pesan_pendek() {
    let mut m = masuk();
    m.pesan = "pendek".to_owned();
    assert!(siapkan(&m).is_err());
}

#[test]
fn gagal_pengaturan_kontak_kirim_nama_pendek() {
    let mut m = masuk();
    m.nama = "A".to_owned();
    assert!(siapkan(&m).is_err());
}

#[test]
fn peringatan_pengaturan_kontak_kirim_email_huruf_besar_dinormalisasi() {
    let siap = siapkan(&masuk()).expect("masukan sah");
    assert_eq!(siap.email, "budi@contoh.id");
}
