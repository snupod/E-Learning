//! Modul pembayaran: pembayaran kursus, invoice, dan pendapatan mentor.
//!
//! Tabel milik modul ini hanya diubah di sini; modul lain mengaksesnya lewat API publik modul ini.

pub mod actions;
pub mod domain;
pub mod handlers;
pub mod models;
pub mod routes;
pub mod seeder;

pub use routes::routes;
