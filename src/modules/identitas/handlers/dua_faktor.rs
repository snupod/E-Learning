//! Tantangan 2FA di sesi: penanda sementara antara kredensial pertama yang sah
//! dan verifikasi kode, dipakai bersama jalur JSON (`/auth/2fa`) dan web
//! (`/login/2fa`). Sesi pending berumur pendek dan ditutup setelah batas percobaan.

use laravel::prelude::*;

use super::super::domain;
use crate::adaptor::waktu::sekarang;

const KUNCI_ID: &str = "dua_faktor.id";
const KUNCI_KEDALUWARSA: &str = "dua_faktor.kedaluwarsa";
const KUNCI_INGAT: &str = "dua_faktor.ingat";
const KUNCI_PERCOBAAN: &str = "dua_faktor.percobaan";

/// Tantangan 2FA yang menunggu kode dari pengguna.
pub struct Tantangan {
    pub user_id: u64,
    pub ingat: bool,
}

/// Mulai tantangan baru setelah email & sandi cocok.
pub fn mulai(session: &Session, user_id: u64, ingat: bool) {
    session.put(KUNCI_ID, user_id);
    session.put(
        KUNCI_KEDALUWARSA,
        domain::dua_faktor::kedaluwarsa_pada(sekarang().as_second()),
    );
    session.put(KUNCI_INGAT, ingat);
    session.put(KUNCI_PERCOBAAN, 0_i64);
}

/// Tantangan yang masih berlaku; tantangan kedaluwarsa langsung dibersihkan.
pub fn ambil(session: &Session) -> Option<Tantangan> {
    let kedaluwarsa: Option<i64> = session.get(KUNCI_KEDALUWARSA);
    if !kedaluwarsa.is_some_and(|kedaluwarsa| domain::dua_faktor::masih_berlaku(kedaluwarsa, sekarang().as_second())) {
        bersihkan(session);
        return None;
    }
    let user_id: Option<u64> = session.get(KUNCI_ID);
    let user_id = user_id?;
    let ingat = session.get::<bool>(KUNCI_INGAT).unwrap_or(false);
    Some(Tantangan { user_id, ingat })
}

/// Catat satu kode salah. Mengembalikan `false` bila batas percobaan tercapai
/// (tantangan sudah ditutup).
pub fn catat_gagal(session: &Session) -> bool {
    let percobaan = session.get::<i64>(KUNCI_PERCOBAAN).unwrap_or(0) + 1;
    session.put(KUNCI_PERCOBAAN, percobaan);
    if domain::dua_faktor::percobaan_habis(percobaan) {
        bersihkan(session);
        return false;
    }
    true
}

/// Hapus seluruh penanda tantangan.
pub fn bersihkan(session: &Session) {
    for kunci in [KUNCI_ID, KUNCI_KEDALUWARSA, KUNCI_INGAT, KUNCI_PERCOBAAN] {
        session.forget(kunci);
    }
}
