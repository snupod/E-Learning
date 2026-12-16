use app::kernel::galat::JenisGalat;
use app::modules::belajar::domain::{MAKS_ISI_CATATAN, normalisasi_isi_catatan};

#[test]
fn alur_belajar_catatan() {
    let tersimpan = normalisasi_isi_catatan("  poin penting bab ini  ").unwrap();
    assert_eq!(tersimpan, "poin penting bab ini");
}

#[test]
fn sukses_belajar_catatan_batas_panjang() {
    let pas = "x".repeat(MAKS_ISI_CATATAN);
    assert_eq!(normalisasi_isi_catatan(&pas).unwrap().len(), MAKS_ISI_CATATAN);
    assert_eq!(normalisasi_isi_catatan("").unwrap(), "");
}

#[test]
fn gagal_belajar_catatan_melebihi_batas() {
    let lewat = "x".repeat(MAKS_ISI_CATATAN + 1);
    let err = normalisasi_isi_catatan(&lewat).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::TidakValid);
    assert_eq!(err.pesan, "Isi catatan maksimal 10000 karakter");
}

#[test]
fn peringatan_belajar_catatan_tanpa_peringatan() {
    // Isi hanya spasi dinormalisasi menjadi kosong, bukan galat.
    assert_eq!(normalisasi_isi_catatan("   \n\t ").unwrap(), "");
}
