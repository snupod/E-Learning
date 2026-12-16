//! Modul belajar: enrollment, progres belajar, tugas, catatan, sertifikat, dan upaya kuis.
//!
//! Tabel milik modul ini hanya diubah di sini; modul lain mengaksesnya lewat API publik modul ini.

pub mod actions;
pub mod domain;
pub mod handlers;
pub mod models;
pub mod routes;
pub mod seeder;

pub use routes::routes;
