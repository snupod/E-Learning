//! Adaptor kontrak [`PenyediaUlasan`] ke actions publik modul sosial.
//!
//! Adaptor tipis: menerjemahkan `daftar_ulasan_kursus` sosial (sudah
//! memuat nama penilai) menjadi DTO kontrak kernel murni. Pendaftaran
//! singleton-nya ada di `src/app.rs`.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::penyedia_ulasan::{PenyediaUlasan, UlasanTampil};
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::sosial::actions::daftar_ulasan_kursus;

/// Penyedia ulasan lewat modul sosial.
pub struct UlasanSosial;

impl PenyediaUlasan for UlasanSosial {
    fn daftar_ulasan_kursus<'a>(&'a self, course_id: u64) -> MasaDepan<'a, Result<Vec<UlasanTampil>, Galat>> {
        Box::pin(async move {
            let halaman = daftar_ulasan_kursus(course_id, 1, 20).await?;
            Ok(halaman
                .items
                .into_iter()
                .map(|dto| UlasanTampil {
                    rating: dto.ulasan.rating,
                    review: dto.ulasan.review,
                    mentor_reply: dto.ulasan.mentor_reply,
                    author_name: dto.author_name,
                    created_at: dto.ulasan.created_at,
                })
                .collect())
        })
    }
}
