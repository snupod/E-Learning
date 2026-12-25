//! Kontrak lintas modul. Tiap kontrak adalah trait murni di submodul sini, diimplementasikan modul
//! pemilik datanya dan didaftarkan ke container; pemakai hanya mengenal kontraknya, bukan modul
//! penyedianya, sehingga arah dependensi tetap satu jalur.
//!
//! Penyedia mendaftar dengan `#[singleton(as = dyn Kontrak)]`; pemakai lewat
//! `Inject<dyn Kontrak>`. Di test diganti tiruan via `app.swap_as`.
//!
//! Fondasi ini kosong: trait kontrak pertama ditambahkan submodul sini oleh modul pertama yang
//! membutuhkannya, beserta implementasinya di adaptor.

pub mod pemeriksa_tugas_kursus;
pub mod pencatat_statistik_kursus;
pub mod pendaftar_media;
pub mod pengirim_notifikasi;
pub mod penyedia_enrollment;
pub mod penyedia_transaksi;
pub mod penyedia_ulasan;
pub mod penyimpan;
