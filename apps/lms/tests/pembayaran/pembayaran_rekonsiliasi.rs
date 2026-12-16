use app::modules::pembayaran::domain::{TOLERANSI_KEDALUWARSA_DTK, kandidat_rekonsiliasi, kedaluwarsa_paksa};

#[test]
fn alur_pembayaran_rekonsiliasi() {
    // Pending berumur lewat batas+toleransi wajib expire paksa.
    assert!(!kedaluwarsa_paksa(120, 24));
    assert!(kedaluwarsa_paksa(24 * 3600 + TOLERANSI_KEDALUWARSA_DTK + 1, 24));
}

#[test]
fn sukses_pembayaran_rekonsiliasi_kandidat_baru() {
    // Baru 1 menit dan belum pernah disinkron: kandidat.
    assert!(kandidat_rekonsiliasi(60, None));
    // Lama tapi sinkron terakhir >15 menit: kandidat lagi.
    assert!(kandidat_rekonsiliasi(3_600, Some(901)));
}

#[test]
fn gagal_pembayaran_rekonsiliasi_belum_batas() {
    // Tepat di batas+toleransi belum expire (syarat: umur > batas).
    assert!(!kedaluwarsa_paksa(24 * 3600 + TOLERANSI_KEDALUWARSA_DTK, 24));
    // Terlalu baru (<30 dtk) jangan diganggu.
    assert!(!kandidat_rekonsiliasi(30, None));
}

#[test]
fn gagal_pembayaran_rekonsiliasi_baru_disinkron() {
    // Lama tetapi baru saja disinkron (<15 mnt) dan berumur >30 mnt: tunggu giliran berikutnya.
    assert!(!kandidat_rekonsiliasi(7_200, Some(60)));
    // Batas jam kecil tetap menghormati toleransi.
    assert!(!kedaluwarsa_paksa(3_600 + 300, 1));
    assert!(kedaluwarsa_paksa(3_600 + 301, 1));
}

#[test]
fn peringatan_pembayaran_rekonsiliasi_tanpa_peringatan() {
    // Pesanan 29 menit belum pernah disinkron tetap kandidat (jalur baru).
    assert!(kandidat_rekonsiliasi(29 * 60, None));
    assert_eq!(TOLERANSI_KEDALUWARSA_DTK, 300);
}
