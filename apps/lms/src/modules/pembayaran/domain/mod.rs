//! Logika murni modul pembayaran: status & transisi, tanda tangan,
//! checkout, invoice/PDF, dan payout. Hanya memakai std, jiff, dan kernel.

pub mod checkout;
pub mod hash;
pub mod invoice;
pub mod payout;
pub mod status;

pub use checkout::{buat_order_id, durasi_hari_ai, periksa_checkout_ai, periksa_checkout_kursus, periksa_format_kupon};
pub use hash::{sha256_hex, sha512_hex, tanda_tangan_untuk, verifikasi_tanda_tangan};
pub use invoice::{
    DataInvoicePdf, LEASE_EMAIL_MENIT, ULANG_EMAIL_DETIK, baris_pdf, boleh_klaim_email, format_rupiah, nomor_invoice,
    render_pdf, waktu_epoch,
};
pub use payout::{
    MIN_PEMBAYARAN_ADMIN, baris_csv, boleh_diproses, escape_csv, periksa_pembuatan_payout, periksa_penolakan_payout,
};
pub use status::{
    FaktaNotifikasi, JenisProdukAi, LEASE_PEMENUHAN_MENIT, StatusBayar, StatusPayout, TOLERANSI_KEDALUWARSA_DTK,
    boleh_klaim_pemenuhan, boleh_transisi, hitung_fee, hitung_net, kandidat_rekonsiliasi, kedaluwarsa_paksa,
    nominal_cocok, petakan_status, status_valid,
};
