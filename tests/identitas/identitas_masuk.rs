//! Proses `identitas_masuk` — keputusan masuk setelah kredensial diperiksa (domain).

use app::modules::identitas::domain::akun::{KeputusanMasuk, keputusan_masuk};
use app::modules::identitas::domain::dua_faktor::{
    format_kode_pemulihan, kedaluwarsa_pada, masih_berlaku, normalisasi_kode_pemulihan, percobaan_habis,
    tampak_kode_pemulihan,
};

#[test]
fn alur_identitas_masuk() {
    assert_eq!(keputusan_masuk(true, true), KeputusanMasuk::Boleh);
}

#[test]
fn sukses_identitas_masuk() {
    assert_eq!(keputusan_masuk(true, true), KeputusanMasuk::Boleh);
}

#[test]
fn gagal_identitas_masuk_sandi_salah() {
    assert_eq!(keputusan_masuk(false, true), KeputusanMasuk::KredensialSalah);
}

#[test]
fn gagal_identitas_masuk_akun_nonaktif() {
    assert_eq!(keputusan_masuk(true, false), KeputusanMasuk::AkunNonaktif);
}

#[test]
fn peringatan_identitas_masuk_sandi_salah_akun_nonaktif() {
    // Sandi salah pada akun nonaktif dilaporkan sebagai kredensial salah:
    // status nonaktif tidak terungkap kepada penebak sandi.
    assert_eq!(keputusan_masuk(false, false), KeputusanMasuk::KredensialSalah);
}

#[test]
fn alur_identitas_masuk_dua_faktor_tantangan() {
    let kini = 1_700_000_000;
    let kedaluwarsa = kedaluwarsa_pada(kini);

    assert_eq!(kedaluwarsa, kini + 300);
    assert!(masih_berlaku(kedaluwarsa, kini));
    assert!(masih_berlaku(kedaluwarsa, kedaluwarsa - 1));
    assert!(!masih_berlaku(kedaluwarsa, kedaluwarsa));
    assert!(!percobaan_habis(4));
    assert!(percobaan_habis(5));
}

#[test]
fn sukses_identitas_masuk_dua_faktor_kode_pemulihan() {
    assert_eq!(format_kode_pemulihan("ABCDEFGHIJ"), "ABCDE-FGHIJ");
    assert_eq!(normalisasi_kode_pemulihan(" abcde-fghij "), "ABCDE-FGHIJ");
    assert!(tampak_kode_pemulihan("ABCDE-FGHIJ"));
    assert!(tampak_kode_pemulihan("abcdefghij"));
}

#[test]
fn gagal_identitas_masuk_dua_faktor_kode_bukan_pemulihan() {
    assert!(!tampak_kode_pemulihan("123456"));
    assert!(!tampak_kode_pemulihan("ABCDE"));
    assert!(!tampak_kode_pemulihan("ABCDE-FGHI!"));
}
