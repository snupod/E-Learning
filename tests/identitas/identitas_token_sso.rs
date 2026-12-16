//! Proses `identitas_token_sso` — token SSO sekali pakai 60 detik (domain murni).

use jiff::Timestamp;

use app::modules::identitas::domain::sso::{self, KeadaanToken};

fn saat(teks: &str) -> Timestamp {
    teks.parse().expect("cap waktu uji valid")
}

#[test]
fn alur_identitas_token_sso() {
    let terbit = saat("2026-12-16T10:00:00Z");
    let berakhir = sso::berakhir_pada(terbit);
    assert_eq!(berakhir, saat("2026-12-16T10:01:00Z"));
    assert_eq!(sso::nilai(berakhir, None, terbit), KeadaanToken::Aktif);
    // URL pengembalian tahan trailing slash pada konfigurasi URL aplikasi.
    assert_eq!(
        sso::url_pengembalian("https://ai.example.com/", "tok-abc"),
        "https://ai.example.com/callback?token=tok-abc"
    );
}

#[test]
fn sukses_identitas_token_sso() {
    let berakhir = saat("2026-12-16T10:01:00Z");
    assert_eq!(
        sso::nilai(berakhir, None, saat("2026-12-16T10:00:59Z")),
        KeadaanToken::Aktif
    );
    assert_eq!(sso::APLIKASI_BAWAAN, "ai-tools");
    assert_eq!(
        sso::url_pengembalian("http://localhost:5174", "x"),
        "http://localhost:5174/callback?token=x"
    );
}

#[test]
fn gagal_identitas_token_sso_terpakai() {
    let berakhir = saat("2026-12-16T10:01:00Z");
    assert_eq!(
        sso::nilai(
            berakhir,
            Some(saat("2026-12-16T10:00:30Z")),
            saat("2026-12-16T10:00:45Z")
        ),
        KeadaanToken::Terpakai
    );
}

#[test]
fn gagal_identitas_token_sso_kedaluwarsa() {
    let berakhir = saat("2026-12-16T10:01:00Z");
    // Tepat di expires_at sudah kedaluwarsa.
    assert_eq!(sso::nilai(berakhir, None, berakhir), KeadaanToken::Kedaluwarsa);
}

#[test]
fn peringatan_identitas_token_sso_terpakai_dan_kedaluwarsa() {
    // Token yang sudah ditukar tetap dilaporkan terpakai walau umurnya juga lewat —
    // penukaran lama menandai terpakai lebih dulu, baru memeriksa umur.
    let berakhir = saat("2026-12-16T10:01:00Z");
    assert_eq!(
        sso::nilai(
            berakhir,
            Some(saat("2026-12-16T10:00:30Z")),
            saat("2026-12-16T10:05:00Z")
        ),
        KeadaanToken::Terpakai
    );
}
