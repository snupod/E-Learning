use app::modules::belajar::domain::{
    LEASE_RENDER_MENIT, MAKS_PERCOBAAN_RENDER, boleh_klaim_render, boleh_terbit, format_kode, kode_valid,
    masih_bisa_render, normalisasi_kode, percobaan_berikutnya, samarkan_email,
};

#[test]
fn alur_belajar_sertifikat() {
    // Terbit -> kode -> klaim lease -> gagal sekali -> masih bisa render lagi.
    assert!(boleh_terbit(true, 4, 4, 100).is_ok());
    let kode = format_kode("ab12", "cd34");
    assert_eq!(kode, "LMS-AB12-CD34");
    assert!(kode_valid(&kode));
    assert!(boleh_klaim_render("processing", 0, false));
    let percobaan = percobaan_berikutnya(0);
    assert_eq!(percobaan, 1);
    assert!(masih_bisa_render(percobaan));
    assert_eq!(LEASE_RENDER_MENIT, 5);
    assert_eq!(MAKS_PERCOBAAN_RENDER, 5);
}

#[test]
fn sukses_belajar_sertifikat_kode_dan_email() {
    assert!(kode_valid("lms-ab12-cd34")); // huruf kecil dinormalisasi
    assert_eq!(normalisasi_kode(" lms-ab12-cd34 "), "LMS-AB12-CD34");
    assert_eq!(samarkan_email("budi.santoso@mail.id"), "bu***@mail.id");
    assert_eq!(samarkan_email("x@mail.id"), "x***@mail.id");
    assert!(boleh_klaim_render("processing", 4, false));
}

#[test]
fn gagal_belajar_sertifikat_belum_selesai() {
    let pesan = "Selesaikan seluruh materi, kuis, dan tugas wajib sebelum mengambil sertifikat";
    assert_eq!(boleh_terbit(false, 4, 4, 100).unwrap_err().pesan, pesan);
    assert_eq!(boleh_terbit(true, 4, 3, 75).unwrap_err().pesan, pesan);
    assert_eq!(boleh_terbit(true, 0, 0, 0).unwrap_err().pesan, pesan);
    assert_eq!(boleh_terbit(true, 4, 4, 99).unwrap_err().pesan, pesan);
}

#[test]
fn gagal_belajar_sertifikat_format_kode() {
    assert!(!kode_valid("LMS-AB1-CD34"));
    assert!(!kode_valid("LMS-AB12-CD3!"));
    assert!(!kode_valid("CERT-AB12-CD34"));
    assert!(!kode_valid(""));
}

#[test]
fn peringatan_belajar_sertifikat_tanpa_peringatan() {
    // Lease masih aktif / sudah ready / percobaan habis: klaim ditolak tanpa galat.
    assert!(!boleh_klaim_render("processing", 0, true));
    assert!(!boleh_klaim_render("ready", 0, false));
    assert!(!boleh_klaim_render("processing", MAKS_PERCOBAAN_RENDER, false));
    assert!(!masih_bisa_render(MAKS_PERCOBAAN_RENDER));
    assert!(masih_bisa_render(MAKS_PERCOBAAN_RENDER - 1));
}
