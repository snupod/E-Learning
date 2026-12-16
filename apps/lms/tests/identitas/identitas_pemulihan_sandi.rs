//! Proses `identitas_pemulihan_sandi` — syarat meminta kode pulih (domain murni).

use jiff::Timestamp;

use app::modules::identitas::domain::akun::boleh_minta_pemulihan;
use app::modules::identitas::domain::otp;

fn saat(teks: &str) -> Timestamp {
    teks.parse().expect("cap waktu uji valid")
}

#[test]
fn alur_identitas_pemulihan_sandi() {
    // Purpose per permintaan unik dari hash challenge id.
    assert_eq!(otp::tujuan_pemulihan("ab12cd"), "reset:ab12cd");
    // Pengguna aktif tanpa kode pulih aktif: boleh meminta.
    assert!(boleh_minta_pemulihan(0, true, true));
    // Kode pulih memakai aturan OTP yang sama (10 menit, 5 percobaan).
    let berakhir = otp::berakhir_pada(saat("2026-12-16T10:00:00Z"));
    assert_eq!(
        otp::nilai_verifikasi(berakhir, 0, saat("2026-12-16T10:03:00Z")),
        otp::KeputusanVerifikasi::Boleh
    );
}

#[test]
fn sukses_identitas_pemulihan_sandi() {
    assert!(boleh_minta_pemulihan(2, true, true));
}

#[test]
fn gagal_identitas_pemulihan_sandi_email_tak_terdaftar() {
    assert!(!boleh_minta_pemulihan(0, false, false));
}

#[test]
fn gagal_identitas_pemulihan_sandi_batas_tiga() {
    assert!(!boleh_minta_pemulihan(3, true, true));
}

#[test]
fn peringatan_identitas_pemulihan_sandi_akun_nonaktif() {
    // Akun nonaktif tidak dikirimi kode; pemanggil tetap menjawab generik.
    assert!(!boleh_minta_pemulihan(0, true, false));
}
