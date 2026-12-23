//! Aturan dua faktor (2FA): masa berlaku tantangan masuk, batas percobaan, dan
//! bentuk kode pemulihan. Murni angka dan teks — tanpa I/O, hash, atau framework.

/// Menit tantangan 2FA setelah kredensial pertama diterima.
pub const MENIT_KEDALUWARSA: i64 = 5;
/// Percobaan kode 2FA maksimal untuk satu tantangan sebelum sesi pending ditutup.
pub const MAKS_PERCOBAAN: i64 = 5;
/// Banyak kode pemulihan sekali pakai yang dibuat saat aktivasi/regenerasi.
pub const JUMLAH_KODE_PEMULIHAN: usize = 8;
/// Panjang kode pemulihan tanpa pemisah.
pub const PANJANG_KODE_PEMULIHAN: usize = 10;
/// Pemisah tampilan kode pemulihan (mis. `ABCDE-FGHIJ`).
pub const PEMISAH_KODE_PEMULIHAN: char = '-';

/// Waktu kedaluwarsa tantangan 2FA dari waktu sekarang (detik Unix).
pub fn kedaluwarsa_pada(kini_detik: i64) -> i64 {
    kini_detik + MENIT_KEDALUWARSA * 60
}

/// Tantangan masih boleh dipakai?
pub fn masih_berlaku(kedaluwarsa: i64, kini_detik: i64) -> bool {
    kini_detik < kedaluwarsa
}

/// Percobaan sudah mencapai batas?
pub fn percobaan_habis(percobaan: i64) -> bool {
    percobaan >= MAKS_PERCOBAAN
}

/// Normalisasi kode pemulihan yang diketik pengguna: potong spasi, huruf besar.
pub fn normalisasi_kode_pemulihan(kode: &str) -> String {
    kode.trim().to_ascii_uppercase()
}

/// Bentuk tampilan kode pemulihan: kelompok 5 karakter dipisah `-`.
pub fn format_kode_pemulihan(mentah: &str) -> String {
    let mentah = mentah.to_ascii_uppercase();
    let mut hasil = String::with_capacity(mentah.len() + mentah.len() / 5);
    for (posisi, huruf) in mentah.chars().enumerate() {
        if posisi > 0 && posisi % 5 == 0 {
            hasil.push(PEMISAH_KODE_PEMULIHAN);
        }
        hasil.push(huruf);
    }
    hasil
}

/// Bentuknya kode pemulihan (bukan TOTP 6 digit)? Dipakai agar pencocokan hash
/// sandi yang mahal hanya dijalankan untuk kode yang memang berbentuk kode pemulihan.
pub fn tampak_kode_pemulihan(kode: &str) -> bool {
    let bersih: String = normalisasi_kode_pemulihan(kode)
        .chars()
        .filter(|huruf| *huruf != PEMISAH_KODE_PEMULIHAN)
        .collect();
    bersih.len() == PANJANG_KODE_PEMULIHAN && bersih.chars().all(|huruf| huruf.is_ascii_alphanumeric())
}
