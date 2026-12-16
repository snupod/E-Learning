//! Logika murni modul katalog: entitas, aturan, dan perhitungan. Hanya memakai std, jiff, dan kernel.

pub mod kelengkapan;
pub mod kupon;
pub mod kurikulum;
pub mod slug;
pub mod status;

pub use kelengkapan::{FaktaKelengkapan, FaktaKursus, FaktaLecture, ItemKelengkapan, Kelengkapan, hitung_kelengkapan};
pub use kupon::{
    FaktaKupon, HasilKupon, JenisDiskon, hitung_potongan, normalisasi_kode, periksa_pembuatan_kupon, validasi_kupon,
};
pub use kurikulum::{
    JenisLecture, JenisSoal, SoalBaru, StatusArtikel, TemplateSertifikat, harga_valid, periksa_isi_lecture,
    periksa_kuis, periksa_poin, periksa_template, urutan_baru,
};
pub use slug::{kandidat_slug, slug_unik, slugify};
pub use status::{
    BahasaKursus, StatusKursus, TingkatKursus, TransisiKursus, boleh_hapus_sebagai_mentor, transisi_approve,
    transisi_arsip, transisi_batal_arsip, transisi_reject, transisi_submit, transisi_ubah, transisi_ubah_kurikulum,
    transisi_unpublish,
};
