//! Logika murni modul sosial: entitas, aturan, dan perhitungan. Hanya memakai std, jiff, dan kernel.

pub mod diskusi;
pub mod notifikasi;
pub mod ulasan;

pub use diskusi::{
    boleh_akses_forum, boleh_balas_ulasan, boleh_hapus_konten, boleh_kelola_pengumuman, periksa_isi,
    urutan_hapus_turunannya,
};
pub use notifikasi::{
    JenisNotifikasi, PERIKSA_STREAM_DETIK, PING_STREAM_DETIK, dedup_penerima, jatuh_tempo_ping, target_balasan_diskusi,
};
pub use ulasan::{agregat_rating, validasi_rating};
