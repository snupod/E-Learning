//! Proses `identitas_admin_pengguna` — aturan admin: peran, paginasi, CSV (domain).

use app::modules::identitas::domain::akun::{
    BarisEkspor, HEADER_EKSPOR, buat_csv, normalisasi_pagiasi, pencarian_valid, peran_boleh_dibuat_admin, peran_valid,
};
use app::modules::identitas::models::Role;

#[test]
fn alur_identitas_admin_pengguna() {
    assert!(peran_boleh_dibuat_admin("mentor"));
    assert!(peran_boleh_dibuat_admin("writer"));
    assert!(peran_boleh_dibuat_admin("creator"));
    assert!(peran_valid("student"));
    assert_eq!(normalisasi_pagiasi(Some(2), Some(50)), (2, 50));
}

#[test]
fn sukses_identitas_admin_pengguna() {
    // Teks enum model sama dengan konstanta domain (satu kebenaran untuk API & DB).
    assert_eq!(Role::Student.sebagai_str(), "student");
    assert_eq!(Role::Mentor.sebagai_str(), "mentor");
    assert_eq!(Role::Writer.sebagai_str(), "writer");
    assert_eq!(Role::Creator.sebagai_str(), "creator");
    assert_eq!(Role::Admin.sebagai_str(), "admin");
    assert_eq!(
        serde_json::to_string(&Role::Admin).expect("serialisasi peran"),
        "\"admin\""
    );
    assert_eq!(Role::dari_str("mentor"), Some(Role::Mentor));
    assert_eq!(Role::dari_str("writer"), Some(Role::Writer));
    assert_eq!(Role::dari_str("creator"), Some(Role::Creator));
    assert_eq!(Role::dari_str("direktur"), None);
    assert!(pencarian_valid(&"a".repeat(80)));
}

#[test]
fn sukses_identitas_admin_pengguna_csv() {
    let baris = [BarisEkspor {
        id: 7,
        name: "Budi \"Bos\" Santoso",
        email: "budi@example.com",
        role: "mentor",
        is_active: true,
        created_at: "2026-12-16T03:00:00Z",
    }];
    let csv = buat_csv(&baris);
    assert_eq!(
        csv,
        format!(
            "{HEADER_EKSPOR}\n\"7\",\"Budi \"\"Bos\"\" Santoso\",\"budi@example.com\",\"mentor\",\"true\",\"2026-12-16T03:00:00Z\""
        )
    );
    // Tanpa baris: hanya header.
    assert_eq!(buat_csv(&[]), HEADER_EKSPOR);
}

#[test]
fn gagal_identitas_admin_pengguna_peran_admin_dari_formulir() {
    // Admin tidak dibuat dari mana pun selain seeder.
    assert!(!peran_boleh_dibuat_admin("admin"));
    assert!(peran_boleh_dibuat_admin("student"));
}

#[test]
fn gagal_identitas_admin_pengguna_peran_tak_dikenal() {
    assert!(!peran_valid("superuser"));
    assert!(!pencarian_valid(&"a".repeat(81)));
}

#[test]
fn peringatan_identitas_admin_pengguna_pagiasi_dijepit() {
    assert_eq!(normalisasi_pagiasi(None, None), (1, 20));
    assert_eq!(normalisasi_pagiasi(Some(0), Some(500)), (1, 100));
    assert_eq!(normalisasi_pagiasi(Some(-3), Some(0)), (1, 1));
}
