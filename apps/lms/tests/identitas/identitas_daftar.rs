//! Proses `identitas_daftar` — validasi pendaftaran publik (domain murni).

use app::modules::identitas::domain::akun;

#[test]
fn alur_identitas_daftar() {
    assert_eq!(akun::normalisasi_email("  Budi@EXAMPLE.com "), "budi@example.com");
    assert!(akun::nama_valid("Budi Santoso"));
    assert!(akun::sandi_valid("rahasia123"));
    assert!(akun::peran_boleh_daftar_publik(akun::PERAN_SISWA));
}

#[test]
fn sukses_identitas_daftar() {
    // Batas bawah: nama 2 karakter dan sandi 8 karakter diterima.
    assert!(akun::nama_valid("Bo"));
    assert!(akun::sandi_valid("12345678"));
    // Nama 80 karakter diterima.
    assert!(akun::nama_valid(&"a".repeat(80)));
}

#[test]
fn gagal_identitas_daftar_sandi_pendek() {
    assert!(!akun::sandi_valid("1234567"));
}

#[test]
fn gagal_identitas_daftar_peran_mentor() {
    // Pendaftaran publik tidak bisa memilih mentor/admin.
    assert!(!akun::peran_boleh_daftar_publik(akun::PERAN_MENTOR));
    assert!(!akun::peran_boleh_daftar_publik(akun::PERAN_ADMIN));
    assert!(!akun::nama_valid("B"));
    assert!(!akun::nama_valid(&"a".repeat(81)));
}

#[test]
fn peringatan_identitas_daftar_sandi_batas_bita() {
    // Batas bcrypt dihitung bita, bukan karakter: "é" = 2 bita.
    assert!(akun::sandi_valid(&"é".repeat(36))); // 72 bita
    assert!(!akun::sandi_valid(&"é".repeat(37))); // 74 bita
}
