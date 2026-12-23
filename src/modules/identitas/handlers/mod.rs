//! Handler HTTP modul identitas: hanya menerjemahkan HTTP menjadi panggilan aksi.
//! Aturan bisnis tidak tinggal di sini; bentuk respons mengikuti kontrak lama sebisa
//! mungkin, dengan sesi framework menggantikan pasangan token lama.

pub mod autentikasi;
pub mod dua_faktor;
pub mod halaman;
pub mod pendaftaran;
pub mod pengguna;
pub mod token;
