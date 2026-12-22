//! Logika murni modul belajar: aturan enrollment, progres, kuis, tugas,
//! catatan, dan sertifikat. Hanya memakai std, jiff, dan kernel.

pub mod catatan;
pub mod enrollment;
pub mod kuis;
pub mod progres;
pub mod sertifikat;
pub mod tugas;

pub use catatan::{MAKS_ISI_CATATAN, normalisasi_isi_catatan};
pub use enrollment::{SumberEnrollment, pemilik_atau_admin, periksa_enroll_baru, periksa_grant_manual};
pub use kuis::{
    HasilKuis, JawabanKuis, JenisSoalKuis, SoalKuis, StatistikKuis, StatusPercobaan, boleh_mencoba_baru,
    lulus_dari_nilai_manual, nilai_kuis, periksa_nilai_manual, pisahkan_jawaban, sisa_percobaan, statistik_koleksi,
};
pub use progres::{
    FaktaPosisiVideo, TransisiSelesaiKursus, boleh_tandai_selesai, item_dihitung_selesai, periksa_posisi_video,
    persen_selesai, transisi_selesai_kursus, tugas_dihitung_selesai,
};
pub use sertifikat::{
    DataSertifikatPdf, LEASE_RENDER_MENIT, MAKS_PERCOBAAN_RENDER, StatusSertifikat, baris_sertifikat,
    boleh_klaim_render, boleh_terbit, format_kode, kode_valid, kunci_pdf_sertifikat, masih_bisa_render,
    normalisasi_kode, percobaan_berikutnya, render_pdf_sertifikat, samarkan_email,
};
pub use tugas::{
    HasilTugasMcq, JawabanTugas, JenisTugas, PenempatanUtama, SoalTugas, boleh_kumpul_ulang_esai,
    boleh_kumpul_ulang_mcq, cocokkan_jawaban, kunci_lampiran_valid, nilai_tugas_mcq, penempatan_utama,
    periksa_nilai_tugas, periksa_soal_tugas, periksa_tugas_baru, sisa_percobaan_tugas, sudah_ditempatkan,
};
