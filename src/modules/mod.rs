//! Modul bisnis. Tiap modul hanya mengekspos API publiknya lewat `mod.rs`; peta modul, pemilik
//! tabel, dan arah dependensinya ada di [`crate::modul`].

pub mod ai;
pub mod belajar;
pub mod identitas;
pub mod katalog;
pub mod media;
pub mod pembayaran;
pub mod pencarian;
pub mod pengaturan;
pub mod sosial;
