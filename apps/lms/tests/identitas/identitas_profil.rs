//! Proses `identitas_profil` — profil sendiri & ganti sandi (domain murni).

use app::modules::identitas::domain::akun::{avatar_valid, bio_valid, boleh_ganti_sandi};

#[test]
fn alur_identitas_profil() {
    // Akun Google murni (sandi belum diatur) boleh langsung mengatur sandi.
    assert!(boleh_ganti_sandi(false, false));
    assert!(avatar_valid("https://cdn.example.com/avatar/budi.png"));
    assert!(avatar_valid("avatar/3f9c1e2b-44aa.png"));
    assert!(bio_valid("Halo, saya Budi."));
}

#[test]
fn sukses_identitas_profil() {
    // Pemilik sandi dengan sandi lama benar boleh mengganti.
    assert!(boleh_ganti_sandi(true, true));
    assert!(bio_valid(&"a".repeat(400)));
}

#[test]
fn gagal_identitas_profil_ganti_sandi_tanpa_sandi_lama() {
    assert!(!boleh_ganti_sandi(true, false));
}

#[test]
fn gagal_identitas_profil_avatar_tidak_valid() {
    assert!(!avatar_valid("bukan url"));
    // Bucket key media harus diawali huruf kecil.
    assert!(!avatar_valid("Avatar/key.png"));
    assert!(!avatar_valid("/tanpa-bucket.png"));
    assert!(!avatar_valid(&"a".repeat(501)));
    assert!(!bio_valid(&"a".repeat(401)));
}

#[test]
fn peringatan_identitas_profil_avatar_kosong() {
    // Avatar kosong berarti mengosongkan foto (bawaan lama "").
    assert!(avatar_valid(""));
    assert!(avatar_valid("http://localhost:9000/avatar/x.png"));
}
