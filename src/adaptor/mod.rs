//! Penghubung kernel murni dengan framework: penerjemahan galat dan sumber waktu. Modul di sini
//! boleh memakai framework dan harus tetap tipis, karena hanya menerjemahkan kontrak kernel.
pub mod galat;
pub mod pemeriksa_tugas_kursus;
pub mod pencatat_statistik_kursus;
pub mod pendaftar_media;
pub mod pengirim_notifikasi;
pub mod penyedia_enrollment;
pub mod penyedia_transaksi;
pub mod penyedia_ulasan;
pub mod penyimpan;
pub mod waktu;
