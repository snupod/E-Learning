//! Adaptor kontrak [`PenyediaTransaksiPeserta`] ke actions publik modul
//! pembayaran.
//!
//! Adaptor tipis: menerjemahkan daftar pembayaran milik pengguna menjadi
//! DTO kontrak kernel murni. Pendaftaran singleton-nya ada di `src/app.rs`.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::penyedia_transaksi::{DaftarTransaksiPeserta, PenyediaTransaksiPeserta, TransaksiPeserta};
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::pembayaran::actions::daftar_pembayaran_saya;

/// Batas baris riwayat transaksi pada halaman belajar.
const BATAS_TRANSAKSI: u64 = 50;

/// Penyedia transaksi peserta lewat modul pembayaran.
pub struct TransaksiPembayaran;

impl PenyediaTransaksiPeserta for TransaksiPembayaran {
    fn daftar_transaksi_peserta<'a>(&'a self, user_id: u64) -> MasaDepan<'a, Result<DaftarTransaksiPeserta, Galat>> {
        Box::pin(async move {
            let (rows, total) = daftar_pembayaran_saya(user_id, None, Some(1), Some(BATAS_TRANSAKSI)).await?;
            Ok(DaftarTransaksiPeserta {
                total,
                items: rows
                    .into_iter()
                    .map(|row| TransaksiPeserta {
                        id: row.payment.id,
                        order_id: row.payment.order_id,
                        course_id: row.payment.course_id,
                        course_title: row.course_title,
                        gross_amount: row.payment.gross_amount,
                        status: row.payment.status,
                        created_at: row.payment.created_at,
                        invoice_number: row.invoice_number,
                    })
                    .collect(),
            })
        })
    }
}
