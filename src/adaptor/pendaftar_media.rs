//! Adaptor kontrak [`PendaftarMedia`] ke actions publik modul media.
//!
//! Adaptor tipis: menerjemahkan metadata berkas kernel menjadi masukan aksi
//! `catat_sertifikat` media. Pendaftaran singleton-nya ada di `src/app.rs`.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::pendaftar_media::{BerkasSertifikat, PendaftarMedia};
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::media::actions::{SertifikatTerbitanMasuk, catat_sertifikat};

/// Pencatat media lewat modul media.
pub struct PendaftarMediaModul;

impl PendaftarMedia for PendaftarMediaModul {
    fn catat_sertifikat<'a>(&'a self, berkas: BerkasSertifikat) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            catat_sertifikat(SertifikatTerbitanMasuk {
                key: berkas.key,
                mime: berkas.mime,
                ukuran_bytes: berkas.ukuran_bytes,
                pemilik_user_id: berkas.pemilik_user_id,
                course_id: berkas.course_id,
            })
            .await
        })
    }
}
