use app::kernel::galat::JenisGalat;
use app::modules::katalog::domain::{
    StatusKursus, boleh_hapus_sebagai_mentor, transisi_approve, transisi_arsip, transisi_batal_arsip, transisi_submit,
    transisi_ubah, transisi_ubah_kurikulum, transisi_unpublish,
};

#[test]
fn alur_katalog_status_kursus() {
    let diajukan = transisi_submit(StatusKursus::Draft).unwrap();
    assert_eq!(diajukan.status, StatusKursus::PendingReview);
    let terbit = transisi_approve(diajukan.status).unwrap();
    assert_eq!(terbit.status, StatusKursus::Published);
    let tarik = transisi_unpublish(terbit.status).unwrap();
    assert_eq!(tarik.status, StatusKursus::Draft);
}

#[test]
fn sukses_katalog_status_kursus_ubah_published_masuk_review() {
    let hasil = transisi_ubah(StatusKursus::Published, false, true).unwrap();
    assert_eq!(hasil.status, StatusKursus::PendingReview);
    assert!(hasil.hapus_catatan_penolakan);
}

#[test]
fn sukses_katalog_status_kursus_admin_ubah_published_tetap() {
    let hasil = transisi_ubah(StatusKursus::Published, true, false).unwrap();
    assert_eq!(hasil.status, StatusKursus::Published);
    assert!(!hasil.hapus_catatan_penolakan);
}

#[test]
fn sukses_katalog_status_kursus_arsip_lalu_pulih_published() {
    let arsip = transisi_arsip(StatusKursus::Published).unwrap();
    assert_eq!(arsip.status, StatusKursus::Archived);
    assert_eq!(arsip.status_sebelum_arsip, Some(StatusKursus::Published));
    let pulih = transisi_batal_arsip(arsip.status, arsip.status_sebelum_arsip, 0).unwrap();
    assert_eq!(pulih.status, StatusKursus::Published);
    assert_eq!(pulih.status_sebelum_arsip, None);
    assert!(pulih.hapus_catatan_penolakan);
}

#[test]
fn sukses_katalog_status_kursus_batal_arsip_tanpa_asal_berpeserta() {
    let pulih = transisi_batal_arsip(StatusKursus::Archived, None, 3).unwrap();
    assert_eq!(pulih.status, StatusKursus::Published);
    let pulih_draft = transisi_batal_arsip(StatusKursus::Archived, None, 0).unwrap();
    assert_eq!(pulih_draft.status, StatusKursus::Draft);
}

#[test]
fn gagal_katalog_status_kursus_submit_dari_published() {
    let err = transisi_submit(StatusKursus::Published).unwrap_err();
    assert_eq!(err.jenis, JenisGalat::AturanBisnis);
    assert_eq!(err.pesan, "Course sudah menunggu review atau terbit");
}

#[test]
fn gagal_katalog_status_kursus_arsip_pending_review() {
    let err = transisi_arsip(StatusKursus::PendingReview).unwrap_err();
    assert_eq!(err.pesan, "Course dalam review, tunggu keputusan admin");
}

#[test]
fn gagal_katalog_status_kursus_hapus_published_berpeserta() {
    let err = boleh_hapus_sebagai_mentor(StatusKursus::Published, 1).unwrap_err();
    assert_eq!(err.pesan, "Course dengan pendaftar tidak boleh dihapus");
    assert!(boleh_hapus_sebagai_mentor(StatusKursus::Draft, 0).is_ok());
    assert!(boleh_hapus_sebagai_mentor(StatusKursus::Published, 0).is_ok());
}

#[test]
fn gagal_katalog_status_kursus_ubah_arsip_ditolak() {
    assert!(transisi_ubah(StatusKursus::Archived, true, true).is_err());
}

#[test]
fn peringatan_katalog_status_kursus_tanpa_peringatan() {
    // Jalur kurikulum pada draft tidak berubah status dan tidak berperingatan.
    let hasil = transisi_ubah_kurikulum(StatusKursus::Draft, false, true);
    assert_eq!(hasil.status, StatusKursus::Draft);
    assert!(!hasil.hapus_catatan_penolakan);
}
