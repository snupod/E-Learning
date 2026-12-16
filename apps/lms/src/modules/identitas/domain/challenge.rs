//! Aturan challenge email (tabel `email_challenges`): sesi tertunda 30 menit yang memuat
//! data pendaftaran/tautan Google sampai kode 6 digit diverifikasi.
//!
//! Paritas lama: kode berumur 10 menit, kirim ulang berjeda 60 detik dan maks 5 kali kirim,
//! verifikasi maks 5 percobaan, dan per alamat email maks 3 challenge aktif bersamaan.
//! Klaimnya atomik (hapus baris) di lapisan aksi; keputusan waktunya murni di sini.

use jiff::{Span, Timestamp};

/// Umur kode dalam challenge, detik (10 menit).
pub const TTL_KODE_DETIK: i64 = 600;
/// Jeda minimum antar pengiriman kode, detik (60 detik).
pub const JEDA_KIRIM_ULANG_DETIK: i64 = 60;
/// Umur sesi challenge sampai harus mulai lagi, detik (30 menit).
pub const TTL_SESI_DETIK: i64 = 30 * 60;
/// Percobaan verifikasi kode maksimum.
pub const MAKS_PERCOBAAN: i64 = 5;
/// Pengiriman kode maksimum per challenge (termasuk yang pertama).
pub const MAKS_KIRIM: i64 = 5;
/// Challenge aktif maksimum per alamat email (registrasi + tautan Google dijadikan satu).
pub const MAKS_AKTIF_PER_EMAIL: i64 = 3;

/// Jadwal waktu satu challenge baru, dihitung dari saat pembuatan.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct JadwalChallenge {
    pub kode_berakhir: Timestamp,
    pub kirim_ulang_pada: Timestamp,
    pub sesi_berakhir: Timestamp,
}

/// Jadwal untuk challenge yang dibuat pada `sekarang`.
pub fn jadwal_dari(sekarang: Timestamp) -> JadwalChallenge {
    JadwalChallenge {
        kode_berakhir: tambah(sekarang, TTL_KODE_DETIK),
        kirim_ulang_pada: tambah(sekarang, JEDA_KIRIM_ULANG_DETIK),
        sesi_berakhir: tambah(sekarang, TTL_SESI_DETIK),
    }
}

fn tambah(saat: Timestamp, detik: i64) -> Timestamp {
    saat.checked_add(Span::new().seconds(detik))
        .expect("tambah durasi challenge tidak meluap")
}

/// Keadaan challenge yang sedang diverifikasi/dikirim ulang.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct KeadaanChallenge {
    pub attempts: i64,
    pub send_count: i64,
    pub kode_berakhir: Timestamp,
    pub kirim_ulang_pada: Timestamp,
    pub sesi_berakhir: Timestamp,
}

/// Hasil pemeriksaan verifikasi kode challenge pada suatu saat.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeputusanVerifikasi {
    /// Boleh dicoba dan diklaim bila kode cocok.
    Boleh,
    /// Kode sudah melewati umurnya.
    KodeKedaluwarsa,
    /// Sesi challenge sudah melewati umurnya.
    SesiKedaluwarsa,
    /// Percobaan sudah mencapai batas.
    PercobaanHabis,
}

impl KeadaanChallenge {
    /// Nilai verifikasi pada `sekarang` (paritas filter atomik lama).
    pub fn nilai_verifikasi(&self, sekarang: Timestamp) -> KeputusanVerifikasi {
        if sekarang >= self.sesi_berakhir {
            KeputusanVerifikasi::SesiKedaluwarsa
        } else if sekarang >= self.kode_berakhir {
            KeputusanVerifikasi::KodeKedaluwarsa
        } else if self.attempts >= MAKS_PERCOBAAN {
            KeputusanVerifikasi::PercobaanHabis
        } else {
            KeputusanVerifikasi::Boleh
        }
    }

    /// Boleh kirim kode baru pada `sekarang`: jeda lewat, percobaan & jumlah kirim belum
    /// habis, dan sesi masih punya sisa lebih dari satu umur kode (syarat lama
    /// `expiresAt > now + TTL` supaya kode kiriman ulang sempat terpakai penuh).
    pub fn boleh_kirim_ulang(&self, sekarang: Timestamp) -> bool {
        self.sesi_berakhir > tambah(sekarang, TTL_KODE_DETIK)
            && self.attempts < MAKS_PERCOBAAN
            && self.send_count < MAKS_KIRIM
            && self.kirim_ulang_pada <= sekarang
    }
}

/// Masih boleh membuat challenge baru untuk email yang sudah punya `jumlah_aktif` aktif?
pub fn boleh_buat_baru(jumlah_aktif: i64) -> bool {
    jumlah_aktif < MAKS_AKTIF_PER_EMAIL
}
