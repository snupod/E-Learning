//! Kontrak pemenuhan order AI lintas modul (dimiliki modul ai).
//!
//! Trait murni: hanya `std`/`jiff`/kernel, tanpa kata framework dan tanpa
//! menyebut modul penyedia. Modul pembayaran memanggil kontrak ini setelah
//! order AI lunas (webhook / penyelesaian manual); implementasinya
//! didaftarkan adaptor di `src/adaptor/`.
//!
//! Pemenuhan idempoten per `order_id`: panggilan ulang untuk order yang
//! sama tidak memperpanjang langganan dua kali dan tidak mengkreditkan
//! top-up dua kali.

use super::penyimpan::MasaDepan;
use crate::kernel::galat::Galat;

/// Satu permintaan pemenuhan order AI yang sudah lunas.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PemenuhanAi {
    /// Pemilik order/penerima manfaat.
    pub user_id: u64,
    /// Id order teks (`ai-...`), kunci idempotensi.
    pub order_id: String,
    /// Jenis produk: `"subscription"` | `"topup"`.
    pub jenis: String,
    /// Id produk teks (mis. `pro_monthly`, `topup_25k`, `topup_custom`).
    pub item_id: String,
    /// Jumlah bruto (IDR): untuk topup = nominal saldo yang dikreditkan;
    /// untuk subscription = harga bruto order (informasi saja).
    pub jumlah_bruto: i64,
    /// Durasi langganan (hari); hanya relevan untuk `subscription`.
    pub durasi_hari: i32,
}

/// Kontrak pemenuhan order AI oleh modul ai.
pub trait PemenuhOrderAi: Send + Sync {
    /// Penuhi satu order lunas. Idempoten per `order_id`.
    fn penuhi<'a>(&'a self, ps: PemenuhanAi) -> MasaDepan<'a, Result<(), Galat>>;
}
