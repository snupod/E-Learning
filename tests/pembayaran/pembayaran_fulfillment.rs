use app::modules::pembayaran::domain::{StatusBayar, boleh_klaim_pemenuhan, hitung_fee, hitung_net};

fn saat(teks: &str) -> jiff::Timestamp {
    teks.parse().expect("cap waktu uji valid")
}

#[test]
fn alur_pembayaran_fulfillment() {
    // Settlement pending dengan lease bebas boleh diklaim; fee 10% dari gross.
    assert!(boleh_klaim_pemenuhan(
        StatusBayar::Settlement,
        true,
        None,
        saat("2026-12-16T10:00:00Z")
    ));
    assert_eq!(hitung_fee(200_000, 10.0), 20_000);
    assert_eq!(hitung_net(200_000, 10.0), 180_000);
}

#[test]
fn sukses_pembayaran_fulfillment_fee_dibulatkan() {
    // Math.round lama: setengah naik.
    assert_eq!(hitung_fee(5, 10.0), 1);
    assert_eq!(hitung_fee(15, 10.0), 2);
    assert_eq!(hitung_fee(100_000, 2.5), 2_500);
    assert_eq!(hitung_fee(100_000, 0.0), 0);
    assert_eq!(hitung_net(100_000, 0.0), 100_000);
}

#[test]
fn gagal_pembayaran_fulfillment_fee_dijepit() {
    // Persen di luar rentang dijepit; gross nol/negatif tanpa fee.
    assert_eq!(hitung_fee(100_000, 150.0), 100_000);
    assert_eq!(hitung_fee(100_000, -5.0), 0);
    assert_eq!(hitung_fee(0, 10.0), 0);
    assert_eq!(hitung_fee(-50_000, 10.0), 0);
    assert_eq!(hitung_net(100_000, 150.0), 0);
}

#[test]
fn gagal_pembayaran_fulfillment_lease_sibuk() {
    let kini = saat("2026-12-16T10:00:00Z");
    // Lease masih berjalan.
    assert!(!boleh_klaim_pemenuhan(
        StatusBayar::Settlement,
        true,
        Some(saat("2026-12-16T10:01:00Z")),
        kini
    ));
    // Bukan settlement / sudah selesai: tidak boleh klaim.
    assert!(!boleh_klaim_pemenuhan(StatusBayar::Pending, true, None, kini));
    assert!(!boleh_klaim_pemenuhan(StatusBayar::Settlement, false, None, kini));
    // Lease kedaluwarsa tepat waktu: boleh.
    assert!(boleh_klaim_pemenuhan(
        StatusBayar::Settlement,
        true,
        Some(saat("2026-12-16T10:00:00Z")),
        kini
    ));
}

#[test]
fn peringatan_pembayaran_fulfillment_tanpa_peringatan() {
    // Fee default 10% untuk gross ganjil tetap deterministik tanpa peringatan.
    assert_eq!(hitung_fee(99_999, 10.0), 10_000);
    assert_eq!(hitung_net(99_999, 10.0), 89_999);
}
