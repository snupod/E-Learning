use std::time::{Duration, Instant};

use app::modules::identitas::domain::challenge::{self, KeadaanChallenge, KeputusanVerifikasi};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_verifikasi_email() {
    let sekarang: jiff::Timestamp = "2026-12-16T10:00:00Z".parse().expect("waktu uji valid");
    let nanti: jiff::Timestamp = "2026-12-16T10:01:01Z".parse().expect("waktu uji valid");
    let jadwal = challenge::jadwal_dari(sekarang);
    let keadaan = KeadaanChallenge {
        attempts: 0,
        send_count: 1,
        kode_berakhir: jadwal.kode_berakhir,
        kirim_ulang_pada: jadwal.kirim_ulang_pada,
        sesi_berakhir: jadwal.sesi_berakhir,
    };
    let mulai = Instant::now();

    for _ in 0..100_000 {
        assert_eq!(keadaan.nilai_verifikasi(sekarang), KeputusanVerifikasi::Boleh);
        assert!(keadaan.boleh_kirim_ulang(nanti));
        assert!(challenge::boleh_buat_baru(2));
    }

    periksa("identitas_verifikasi_email", Duration::from_secs(5), mulai.elapsed());
}
