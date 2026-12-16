//! Handler HTTP modul media: hanya menerjemahkan HTTP menjadi panggilan aksi.

pub mod media;

use crate::adaptor::galat::ke_galat_framework;
use crate::kernel::hasil::HasilProses;

/// Terjemahkan hasil proses modul menjadi hasil handler framework.
pub fn hasil<T>(hasil: HasilProses<T>) -> laravel::Result<T> {
    match hasil {
        HasilProses::Sukses(nilai) => Ok(nilai),
        HasilProses::DenganPeringatan { nilai, .. } => Ok(nilai),
        HasilProses::Gagal(galat) => Err(ke_galat_framework(galat)),
    }
}
