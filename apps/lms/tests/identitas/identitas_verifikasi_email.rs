//! Proses `identitas_verifikasi_email` — challenge email (domain murni).

use jiff::Timestamp;

use app::modules::identitas::domain::challenge::{self, KeadaanChallenge, KeputusanVerifikasi};

fn saat(teks: &str) -> Timestamp {
    teks.parse().expect("cap waktu uji valid")
}

fn keadaan_awal() -> KeadaanChallenge {
    let jadwal = challenge::jadwal_dari(saat("2026-12-16T10:00:00Z"));
    KeadaanChallenge {
        attempts: 0,
        send_count: 1,
        kode_berakhir: jadwal.kode_berakhir,
        kirim_ulang_pada: jadwal.kirim_ulang_pada,
        sesi_berakhir: jadwal.sesi_berakhir,
    }
}

#[test]
fn alur_identitas_verifikasi_email() {
    let jadwal = challenge::jadwal_dari(saat("2026-12-16T10:00:00Z"));
    assert_eq!(jadwal.kode_berakhir, saat("2026-12-16T10:10:00Z"));
    assert_eq!(jadwal.kirim_ulang_pada, saat("2026-12-16T10:01:00Z"));
    assert_eq!(jadwal.sesi_berakhir, saat("2026-12-16T10:30:00Z"));

    let keadaan = keadaan_awal();
    assert_eq!(
        keadaan.nilai_verifikasi(saat("2026-12-16T10:05:00Z")),
        KeputusanVerifikasi::Boleh
    );
    // Sesudah jeda 60 detik kirim ulang boleh (sesi masih panjang).
    assert!(keadaan.boleh_kirim_ulang(saat("2026-12-16T10:01:01Z")));
}

#[test]
fn sukses_identitas_verifikasi_email() {
    // Di bawah batas aktif per email challenge baru masih boleh dibuat.
    assert!(challenge::boleh_buat_baru(2));
    assert!(challenge::boleh_buat_baru(0));
}

#[test]
fn gagal_identitas_verifikasi_email_kode_kedaluwarsa() {
    let keadaan = keadaan_awal();
    assert_eq!(
        keadaan.nilai_verifikasi(saat("2026-12-16T10:10:00Z")),
        KeputusanVerifikasi::KodeKedaluwarsa
    );
}

#[test]
fn gagal_identitas_verifikasi_email_percobaan_habis() {
    let mut keadaan = keadaan_awal();
    keadaan.attempts = challenge::MAKS_PERCOBAAN;
    assert_eq!(
        keadaan.nilai_verifikasi(saat("2026-12-16T10:05:00Z")),
        KeputusanVerifikasi::PercobaanHabis
    );
    // Sesi lewat umur didahulukan atas kode yang juga lewat.
    assert_eq!(
        keadaan.nilai_verifikasi(saat("2026-12-16T10:30:00Z")),
        KeputusanVerifikasi::SesiKedaluwarsa
    );
}

#[test]
fn gagal_identitas_verifikasi_email_batas_aktif() {
    assert!(!challenge::boleh_buat_baru(3));
}

#[test]
fn peringatan_identitas_verifikasi_email_kirim_ulang_terlalu_awal() {
    let keadaan = keadaan_awal();
    // Baru 30 detik: jeda 60 detik belum lewat.
    assert!(!keadaan.boleh_kirim_ulang(saat("2026-12-16T10:00:30Z")));
    // Sesi tersisa tepat satu umur kode: kirim ulang tidak lagi membuka peluang penuh.
    assert!(!keadaan.boleh_kirim_ulang(saat("2026-12-16T10:20:00Z")));
    // Jumlah kirim sudah 5: tidak boleh lagi walau jeda lewat.
    let mut habis = keadaan_awal();
    habis.send_count = challenge::MAKS_KIRIM;
    assert!(!habis.boleh_kirim_ulang(saat("2026-12-16T10:05:00Z")));
}
