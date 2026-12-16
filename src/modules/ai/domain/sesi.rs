//! Aturan sesi percakapan AI: judul bawaan/otomatis, batas pesan per sesi,
//! dan teks relay ke layanan eksternal (port `ai-workspace.service.ts` lama).

/// Judul sesi bawaan (teks kolom `title`).
pub const JUDUL_BAWAAN: &str = "Percakapan baru";
/// Batas pesan per sesi bawaan (env lama `AI_MAX_MESSAGES_PER_SESSION`).
pub const MAKS_PESAN_PER_SESI_BAWAAN: u64 = 400;
/// Panjang potongan pesan pertama untuk judul otomatis (lama: 36 karakter).
pub const MAKS_JUDUL_OTOMATIS: usize = 36;
/// Pesan galat relay ke layanan AI eksternal (status HTTP 503 di handler).
pub const PESAN_LAYANAN_TIDAK_TERSEDIA: &str = "Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat.";

/// Judul dari pesan pertama bila judul masih bawaan: teks dipotong
/// 36 karakter + "..." bila lebih panjang (port lama; dihitung per `char`,
/// lama per unit UTF-16 — deviasi hanya untuk teks non-BMP).
pub fn judul_untuk(teks_pertama: &str, judul_terkini: &str) -> String {
    if judul_terkini != JUDUL_BAWAAN || teks_pertama.is_empty() {
        return judul_terkini.to_owned();
    }
    if teks_pertama.chars().count() > MAKS_JUDUL_OTOMATIS {
        let potong: String = teks_pertama.chars().take(MAKS_JUDUL_OTOMATIS).collect();
        format!("{potong}...")
    } else {
        teks_pertama.to_owned()
    }
}

/// Boleh menambah satu pasang pesan lagi? (jumlah pesan sesi < batas).
pub fn boleh_tambah_pesan(jumlah_pesan: u64, maks_per_sesi: u64) -> bool {
    jumlah_pesan < maks_per_sesi
}

/// Teks yang diteruskan ke layanan AI eksternal, termasuk catatan lampiran
/// persis lama: `\n\n[Pengguna melampirkan berkas: a, b]`.
pub fn teks_relay(teks: &str, nama_lampiran: &[String]) -> String {
    if nama_lampiran.is_empty() {
        teks.to_owned()
    } else {
        format!("{teks}\n\n[Pengguna melampirkan berkas: {}]", nama_lampiran.join(", "))
    }
}
