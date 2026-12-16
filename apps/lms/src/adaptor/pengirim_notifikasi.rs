//! Adaptor kontrak [`PengirimNotifikasi`] ke actions publik modul sosial.
//!
//! Adaptor tipis: menerjemahkan kontrak kernel murni menjadi panggilan
//! `buat_notifikasi` sosial (jenis teks → enum domain sosial, rujukan kontrak
//! → `RefNotifikasi` sosial). Pendaftaran singleton-nya ada di `src/app.rs`.

use crate::kernel::galat::Galat;
use crate::kernel::kontrak::pengirim_notifikasi::{PengirimNotifikasi, RefTujuan};
use crate::kernel::kontrak::penyimpan::MasaDepan;
use crate::modules::sosial::actions::buat_notifikasi;
use crate::modules::sosial::domain::JenisNotifikasi;
use crate::modules::sosial::models::RefNotifikasi;

/// Pengirim notifikasi lewat modul sosial.
pub struct PengirimSosial;

fn petakan_ref(ref_: Option<RefTujuan>) -> Option<RefNotifikasi> {
    ref_.map(|r| RefNotifikasi {
        kind: r.jenis_ref,
        id: r.id,
        course_id: r.course_id,
    })
}

impl PengirimNotifikasi for PengirimSosial {
    fn kirim_ke_satu<'a>(
        &'a self,
        user_id: u64,
        jenis: &'a str,
        judul: &'a str,
        isi: &'a str,
        ref_: Option<RefTujuan>,
    ) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            buat_notifikasi(
                &[user_id],
                JenisNotifikasi::dari_str_atau_system(jenis),
                judul,
                isi,
                petakan_ref(ref_),
            )
            .await
            .map(|_| ())
        })
    }

    fn kirim_ke_banyak<'a>(
        &'a self,
        user_ids: &'a [u64],
        jenis: &'a str,
        judul: &'a str,
        isi: &'a str,
        ref_: Option<RefTujuan>,
    ) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            buat_notifikasi(
                user_ids,
                JenisNotifikasi::dari_str_atau_system(jenis),
                judul,
                isi,
                petakan_ref(ref_),
            )
            .await
            .map(|_| ())
        })
    }
}
