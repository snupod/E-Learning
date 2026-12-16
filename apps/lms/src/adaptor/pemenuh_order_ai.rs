//! Adaptor kontrak [`PemenuhOrderAi`] ke actions publik modul ai.
//!
//! Adaptor tipis: menerjemahkan kontrak kernel murni menjadi panggilan
//! `penuhi_order_ai` modul ai. Pendaftaran singleton
//! `#[singleton(as = dyn PemenuhOrderAi)]` ada di `src/app.rs` (tugas
//! integrasi, pola sama dengan `PengirimSosial`).

use crate::kernel::galat::Galat;
use crate::kernel::hasil::HasilProses;
use crate::kernel::kontrak::pemenuh_order_ai::{PemenuhOrderAi, PemenuhanAi};
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::ai::actions;

/// Pemenuh order AI lewat modul ai.
pub struct PemenuhAiModul;

impl PemenuhOrderAi for PemenuhAiModul {
    fn penuhi<'a>(&'a self, ps: PemenuhanAi) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            match actions::penuhi_order_ai(
                ps.user_id,
                &ps.order_id,
                &ps.jenis,
                &ps.item_id,
                ps.jumlah_bruto,
                ps.durasi_hari,
            )
            .await
            {
                HasilProses::Sukses(()) | HasilProses::DenganPeringatan { .. } => Ok(()),
                HasilProses::Gagal(galat) => Err(galat),
            }
        })
    }
}
