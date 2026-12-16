//! Proses `identitas_otp` — OTP pendaftaran sekali pakai (domain murni).

use jiff::Timestamp;

use app::modules::identitas::domain::otp;

fn saat(teks: &str) -> Timestamp {
    teks.parse().expect("cap waktu uji valid")
}

#[test]
fn alur_identitas_otp() {
    let dibuat = saat("2026-12-16T10:00:00Z");
    let berakhir = otp::berakhir_pada(dibuat);
    assert_eq!(berakhir, saat("2026-12-16T10:10:00Z"));
    // Percobaan pertama di menit pertama boleh; kode diformat 6 digit.
    assert_eq!(
        otp::nilai_verifikasi(berakhir, 0, saat("2026-12-16T10:01:00Z")),
        otp::KeputusanVerifikasi::Boleh
    );
    assert_eq!(otp::kode_dari(7), "000007");
    assert!(otp::kode_valid("000007"));
    // Purpose pemulihan berformat reset:<hash>.
    assert_eq!(otp::tujuan_pemulihan("ab12"), "reset:ab12");
}

#[test]
fn sukses_identitas_otp() {
    let berakhir = saat("2026-12-16T10:10:00Z");
    // Percobaan ke-5 (attempts sudah 4 di DB) masih boleh.
    assert_eq!(
        otp::nilai_verifikasi(berakhir, 4, saat("2026-12-16T10:09:00Z")),
        otp::KeputusanVerifikasi::Boleh
    );
    assert!(otp::kode_valid("123456"));
    assert_eq!(otp::TUJUAN_DAFTAR, "register");
}

#[test]
fn gagal_identitas_otp_kedaluwarsa() {
    let berakhir = saat("2026-12-16T10:10:00Z");
    // Tepat di expires_at sudah kedaluwarsa (batas inklusif).
    assert_eq!(
        otp::nilai_verifikasi(berakhir, 0, berakhir),
        otp::KeputusanVerifikasi::Kedaluwarsa
    );
}

#[test]
fn gagal_identitas_otp_percobaan_habis() {
    let berakhir = saat("2026-12-16T10:10:00Z");
    assert_eq!(
        otp::nilai_verifikasi(berakhir, otp::MAKS_PERCOBAAN, saat("2026-12-16T10:05:00Z")),
        otp::KeputusanVerifikasi::PercobaanHabis
    );
}

#[test]
fn peringatan_identitas_otp_satu_detik_sebelum_batas() {
    let berakhir = saat("2026-12-16T10:10:00Z");
    assert_eq!(
        otp::nilai_verifikasi(berakhir, 4, saat("2026-12-16T10:09:59Z")),
        otp::KeputusanVerifikasi::Boleh
    );
    assert!(!otp::kode_valid("12345"));
    assert!(!otp::kode_valid("12345a"));
}
