//! Kontrak pengiriman notifikasi lintas modul (dimiliki modul sosial).
//!
//! Trait murni: hanya `std`/`jiff`/kernel, tanpa kata framework dan tanpa
//! menyebut modul penyedia. Modul yang butuh mengirim notifikasi (misalnya
//! belajar saat peserta mendaftar atau menyelesaikan kursus) hanya mengenal
//! kontrak ini lewat `Inject<dyn PengirimNotifikasi>`; implementasinya
//! didaftarkan adaptor di `src/adaptor/`.
//!
//! `jenis` adalah teks jenis notifikasi milik penyedia (misalnya
//! `"course_welcome"`); nilai tak dikenal diserahkan ke penyedia (jatuh ke
//! jenis cadangan `system` di sosial).

use super::penyimpan::MasaDepan;
use crate::kernel::galat::Galat;

/// Rujukan tujuan satu notifikasi (padanan `ref` lama: jenis rujukan, id
/// teks, dan id kursus numerik opsional).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct RefTujuan {
    pub jenis_ref: Option<String>,
    pub id: Option<String>,
    pub course_id: Option<u64>,
}

/// Kontrak pengiriman notifikasi ke satu atau banyak pengguna.
pub trait PengirimNotifikasi: Send + Sync {
    /// Kirim satu notifikasi ke satu pengguna.
    fn kirim_ke_satu<'a>(
        &'a self,
        user_id: u64,
        jenis: &'a str,
        judul: &'a str,
        isi: &'a str,
        ref_: Option<RefTujuan>,
    ) -> MasaDepan<'a, Result<(), Galat>>;

    /// Kirim notifikasi yang sama ke banyak pengguna (penerima didedup
    /// dan id 0 dibuang oleh penyedia).
    fn kirim_ke_banyak<'a>(
        &'a self,
        user_ids: &'a [u64],
        jenis: &'a str,
        judul: &'a str,
        isi: &'a str,
        ref_: Option<RefTujuan>,
    ) -> MasaDepan<'a, Result<(), Galat>>;
}
