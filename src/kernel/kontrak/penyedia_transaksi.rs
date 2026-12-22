//! Kontrak penyedia transaksi peserta lintas modul (dimiliki modul pembayaran).
//!
//! Trait murni: hanya `std`/`jiff`/kernel, tanpa kata framework dan tanpa
//! menyebut modul penyedia. Halaman belajar menampilkan riwayat transaksi
//! peserta, tetapi modul belajar tidak boleh mengimpor modul pembayaran
//! (modul lebih lanjut di daftar modul); pemakai hanya mengenal kontrak ini
//! lewat `Inject<dyn PenyediaTransaksiPeserta>`, implementasinya didaftarkan
//! adaptor di `src/adaptor/`.

use jiff::Timestamp;

use super::penyimpan::MasaDepan;
use crate::kernel::galat::Galat;

/// Satu transaksi peserta yang aman ditampilkan di halaman belajar.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TransaksiPeserta {
    /// Id baris transaksi.
    pub id: u64,
    /// Nomor pesanan gateway, dipakai tautan unduh invoice.
    pub order_id: String,
    /// Kursus yang dibeli.
    pub course_id: u64,
    /// Judul kursus saat dibaca; `None` bila kursus sudah tidak ada.
    pub course_title: Option<String>,
    /// Jumlah bruto yang dibayar (IDR).
    pub gross_amount: i64,
    /// Status transaksi (`pending`, `settlement`, dan seterusnya).
    pub status: String,
    /// Waktu transaksi dibuat.
    pub created_at: Timestamp,
    /// Nomor invoice bila sudah terbit; `None` berarti belum bisa diunduh.
    pub invoice_number: Option<String>,
}

/// Daftar transaksi peserta beserta jumlah seluruh transaksi.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DaftarTransaksiPeserta {
    pub items: Vec<TransaksiPeserta>,
    pub total: u64,
}

/// Kontrak riwayat transaksi satu peserta oleh modul pembayaran.
pub trait PenyediaTransaksiPeserta: Send + Sync {
    /// Transaksi terbaru milik `user_id` (maksimum sesuai batas penyedia).
    fn daftar_transaksi_peserta<'a>(&'a self, user_id: u64) -> MasaDepan<'a, Result<DaftarTransaksiPeserta, Galat>>;
}
