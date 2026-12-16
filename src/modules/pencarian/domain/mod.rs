//! Logika murni modul pencarian: entitas, aturan, dan perhitungan. Hanya memakai std, jiff, dan kernel.

pub mod dokumen;
pub mod indeks;
pub mod kueri;
pub mod pemutus;

pub use dokumen::{
    BAHASA_DEFAULT, DokumenIndeks, FaktaKursusDokumen, KESULITAN_DEFAULT, MATA_UANG_DEFAULT, NAMA_KATEGORI_DEFAULT,
    NAMA_MENTOR_DEFAULT, buat_dokumen,
};
pub use indeks::{
    ANALYZER_PENCARIAN, DefinisiIndeks, FILTER_ANALISIS, INDEKS_AWAL, INTERVAL_AWAL_MS, INTERVAL_MIN_MS, NODE_AWAL,
    PROPERTI_INDEKS, PropertiIndeks, REFRESH_AWAL, REPLIKAS_AWAL, SHARDS_AWAL, definisi_indeks, interval_valid_ms,
    nama_indeks_versi,
};
pub use kueri::{
    BATAS_AWAL, BATAS_MAKS, HALAMAN_AWAL, JENDELA_MAKS, KueriEs, PANJANG_KATA_MAKS, PermintaanNormal,
    PermintaanPencarian, SaringanFallback, Urutan, UrutanEs, bangun_kueri_es, normalisasi, saringan_fallback,
};
pub use pemutus::{AMBANG_GAGAL, DURASI_TERBUKA_MS, Pemutus};
