//! Proses `identitas_google` — keputusan masuk/daftar/taut akun Google (domain).

use app::modules::identitas::domain::google::{
    KeputusanGoogle, KonteksAkunGoogle, ModeGoogle, ProfilGoogle, nama_kandidat, nilai,
};

fn profil_valid() -> ProfilGoogle {
    ProfilGoogle {
        subject: "sub-123".to_owned(),
        email: "budi@example.com".to_owned(),
        email_verified: true,
        name: Some("Budi".to_owned()),
        nonce_cocok: true,
    }
}

fn tanpa_konteks() -> KonteksAkunGoogle {
    KonteksAkunGoogle::default()
}

#[test]
fn alur_identitas_google() {
    let konteks = KonteksAkunGoogle {
        tertaut_subject: Some(true),
        akun_email: None,
    };
    assert_eq!(
        nilai(ModeGoogle::Masuk, &profil_valid(), &konteks),
        KeputusanGoogle::MasukPenggunaAda
    );
}

#[test]
fn sukses_identitas_google_daftar_akun_baru() {
    assert_eq!(
        nilai(ModeGoogle::Daftar, &profil_valid(), &tanpa_konteks()),
        KeputusanGoogle::BuatAkunBaru
    );
    assert_eq!(nama_kandidat(Some("Budi"), "budi@example.com"), "Budi");
    // Nama profil kosong jatuh ke bagian lokal email.
    assert_eq!(nama_kandidat(Some("  "), "budi@example.com"), "budi");
    // Bagian lokal pun terlalu pendek: nama generik.
    assert_eq!(nama_kandidat(None, "a@example.com"), "Pengguna Google");
    // Nama panjang dipotong 80 karakter.
    assert_eq!(
        nama_kandidat(Some(&"a".repeat(90)), "x@example.com").chars().count(),
        80
    );
}

#[test]
fn gagal_identitas_google_mode_masuk_tak_membuat_akun() {
    // Kebijakan lama: login Google tidak pernah membuat akun baru.
    assert_eq!(
        nilai(ModeGoogle::Masuk, &profil_valid(), &tanpa_konteks()),
        KeputusanGoogle::TolakBelumTerdaftar
    );
    // Mode tak dikenal (termasuk kosong) diperlakukan sebagai Masuk.
    assert_eq!(ModeGoogle::dari_str(""), ModeGoogle::Masuk);
    assert_eq!(ModeGoogle::dari_str("register"), ModeGoogle::Daftar);
}

#[test]
fn gagal_identitas_google_nonce() {
    let mut profil = profil_valid();
    profil.nonce_cocok = false;
    assert_eq!(
        nilai(ModeGoogle::Daftar, &profil, &tanpa_konteks()),
        KeputusanGoogle::TolakNonce
    );
}

#[test]
fn gagal_identitas_google_subjek_lain() {
    let konteks = KonteksAkunGoogle {
        tertaut_subject: None,
        akun_email: Some((true, Some("sub-lain".to_owned()))),
    };
    assert_eq!(
        nilai(ModeGoogle::Masuk, &profil_valid(), &konteks),
        KeputusanGoogle::TolakSubjectLain
    );
}

#[test]
fn gagal_identitas_google_akun_nonaktif() {
    let konteks = KonteksAkunGoogle {
        tertaut_subject: Some(false),
        akun_email: None,
    };
    assert_eq!(
        nilai(ModeGoogle::Daftar, &profil_valid(), &konteks),
        KeputusanGoogle::TolakAkunNonaktif
    );
}

#[test]
fn peringatan_identitas_google_email_belum_terverifikasi() {
    let mut profil = profil_valid();
    profil.email_verified = false;
    assert_eq!(
        nilai(ModeGoogle::Daftar, &profil, &tanpa_konteks()),
        KeputusanGoogle::TolakProfil
    );
}

#[test]
fn peringatan_identitas_google_tautan_lewat_kode() {
    // Akun lokal dengan email sama TIDAK langsung ditautkan: verifikasi kotak surat
    // lewat challenge email dulu.
    let konteks = KonteksAkunGoogle {
        tertaut_subject: None,
        akun_email: Some((true, None)),
    };
    assert_eq!(
        nilai(ModeGoogle::Masuk, &profil_valid(), &konteks),
        KeputusanGoogle::TautkanMelaluiChallenge
    );
}
