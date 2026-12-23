//! TOTP (RFC 6238) berbasis HOTP (RFC 4226) dengan HMAC-SHA1, base32 RFC 4648,
//! dan URI `otpauth://` untuk aplikasi authenticator.
//!
//! Murni Rust: hanya std, `hmac`, dan `sha1` (tanpa framework), sehingga aturan
//! kode bisa diuji dengan vektor resmi RFC tanpa aplikasi maupun basis data.

use hmac::{Hmac, KeyInit, Mac};
use sha1::Sha1;

/// Alfabet base32 RFC 4648 (huruf besar, tanpa padding pada keluaran).
const ALFABET_BASE32: &[u8; 32] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/// Panjang satu langkah TOTP dalam detik (RFC 6238 menetapkan 30).
pub const LANGKAH_DETIK: i64 = 30;
/// Banyak digit kode yang diterima aplikasi authenticator.
pub const DIGIT: u32 = 6;
/// Jendela toleransi ±1 langkah untuk selisih jam kecil.
pub const JENDELA: i64 = 1;

type HmacSha1 = Hmac<Sha1>;

/// HMAC-SHA1 atas `pesan` dengan `kunci` (panjang kunci bebas).
fn hmac_sha1(kunci: &[u8], pesan: &[u8]) -> [u8; 20] {
    let mut mac = HmacSha1::new_from_slice(kunci).expect("HMAC menerima kunci dengan panjang apa pun");
    mac.update(pesan);
    let hasil = mac.finalize().into_bytes();
    let mut keluar = [0u8; 20];
    keluar.copy_from_slice(&hasil);
    keluar
}

/// Kode HOTP (RFC 4226) untuk `hitungan`, dipotong dinamis menjadi `digit` angka.
pub fn kode_hotp(rahasia: &[u8], hitungan: u64, digit: u32) -> String {
    let digest = hmac_sha1(rahasia, &hitungan.to_be_bytes());
    let offset = usize::from(digest[19] & 0x0f);
    let biner = (u32::from(digest[offset] & 0x7f) << 24)
        | (u32::from(digest[offset + 1]) << 16)
        | (u32::from(digest[offset + 2]) << 8)
        | u32::from(digest[offset + 3]);
    let kode = biner % 10u32.pow(digit);
    format!("{kode:0lebar$}", lebar = digit as usize)
}

/// Nomor langkah TOTP pada waktu Unix `waktu_detik` (dibulatkan ke bawah).
pub fn langkah_pada(waktu_detik: i64) -> u64 {
    u64::try_from(waktu_detik.max(0) / LANGKAH_DETIK).unwrap_or(0)
}

/// Kode TOTP 6 digit untuk `rahasia` (bita kunci asli, bukan base32) pada waktu Unix.
pub fn kode_totp(rahasia: &[u8], waktu_detik: i64) -> String {
    kode_hotp(rahasia, langkah_pada(waktu_detik), DIGIT)
}

/// Perbandingan waktu konstan untuk kode rahasia berukuran tetap.
fn banding_konstan(kiri: &[u8], kanan: &[u8]) -> bool {
    if kiri.len() != kanan.len() {
        return false;
    }
    let mut beda = 0u8;
    for (a, b) in kiri.iter().zip(kanan) {
        beda |= a ^ b;
    }
    beda == 0
}

/// Verifikasi kode TOTP pada waktu Unix, toleran ±[`JENDELA`] langkah.
pub fn verifikasi(rahasia: &[u8], kode: &str, waktu_detik: i64) -> bool {
    let kode = kode.trim();
    if kode.len() != DIGIT as usize || !kode.bytes().all(|bita| bita.is_ascii_digit()) {
        return false;
    }
    let langkah = langkah_pada(waktu_detik);
    (-JENDELA..=JENDELA).any(|selisih| {
        let hitungan = langkah.saturating_add_signed(selisih);
        banding_konstan(kode_hotp(rahasia, hitungan, DIGIT).as_bytes(), kode.as_bytes())
    })
}

/// Verifikasi kode TOTP dari rahasia base32 (yang dibagikan ke authenticator).
pub fn verifikasi_base32(rahasia_base32: &str, kode: &str, waktu_detik: i64) -> bool {
    let Some(rahasia) = base32_decode(rahasia_base32) else {
        return false;
    };
    verifikasi(&rahasia, kode, waktu_detik)
}

/// Base32 RFC 4648 tanpa padding (huruf besar).
pub fn base32_encode(data: &[u8]) -> String {
    let mut keluaran = String::with_capacity(data.len().div_ceil(5) * 8);
    let mut buffer: u32 = 0;
    let mut bit = 0u32;
    for &bita in data {
        buffer = (buffer << 8) | u32::from(bita);
        bit += 8;
        while bit >= 5 {
            bit -= 5;
            keluaran.push(char::from(ALFABET_BASE32[((buffer >> bit) & 0x1f) as usize]));
        }
        buffer &= (1 << bit) - 1;
    }
    if bit > 0 {
        keluaran.push(char::from(ALFABET_BASE32[((buffer << (5 - bit)) & 0x1f) as usize]));
    }
    keluaran
}

/// Dekode base32 RFC 4648: huruf kecil diterima, padding `=` dan spasi diabaikan,
/// bit sisa harus nol. `None` bila ada huruf di luar alfabet atau bit sisa tidak nol.
pub fn base32_decode(teks: &str) -> Option<Vec<u8>> {
    let mut keluaran = Vec::with_capacity(teks.len() * 5 / 8);
    let mut buffer: u32 = 0;
    let mut bit = 0u32;
    for huruf in teks.chars().filter(|c| *c != '=' && !c.is_whitespace()) {
        let huruf = huruf.to_ascii_uppercase();
        let nilai = ALFABET_BASE32.iter().position(|&a| a == huruf as u8)? as u32;
        buffer = (buffer << 5) | nilai;
        bit += 5;
        if bit >= 8 {
            bit -= 8;
            keluaran.push(((buffer >> bit) & 0xff) as u8);
        }
        buffer &= (1 << bit) - 1;
    }
    if bit >= 5 || buffer != 0 {
        return None;
    }
    Some(keluaran)
}

/// Persen-encode satu teks untuk label/parameter URI (RFC 3986 tidak ketat).
fn url_encode(teks: &str) -> String {
    let mut keluaran = String::with_capacity(teks.len());
    for bita in teks.bytes() {
        match bita {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                keluaran.push(char::from(bita));
            }
            _ => keluaran.push_str(&format!("%{bita:02X}")),
        }
    }
    keluaran
}

/// URI `otpauth://totp` yang bisa dimasukkan manual ke aplikasi authenticator.
pub fn url_otpauth(rahasia_base32: &str, akun: &str, penerbit: &str) -> String {
    format!(
        "otpauth://totp/{}?secret={}&issuer={}&algorithm=SHA1&digits={}&period={}",
        url_encode(&format!("{penerbit}:{akun}")),
        rahasia_base32,
        url_encode(penerbit),
        DIGIT,
        LANGKAH_DETIK,
    )
}

#[cfg(test)]
mod tests {
    use super::{base32_decode, base32_encode, kode_hotp, kode_totp, verifikasi};

    /// Rahasia contoh RFC 6238 (ASCII "12345678901234567890").
    const RAHASIA_RFC: &[u8] = b"12345678901234567890";

    #[test]
    fn sukses_identitas_masuk_totp_vektor_rfc6238() {
        // Lampiran B RFC 6238, varian SHA1, 8 digit.
        let vektor = [
            (59, "94287082"),
            (1_111_111_109, "07081804"),
            (1_111_111_111, "14050471"),
            (1_234_567_890, "89005924"),
            (2_000_000_000, "69279037"),
            (20_000_000_000, "65353130"),
        ];
        for (waktu, harapan) in vektor {
            let langkah = u64::try_from(waktu / 30).expect("langkah positif");
            assert_eq!(kode_hotp(RAHASIA_RFC, langkah, 8), harapan, "waktu {waktu}");
            assert_eq!(kode_totp(RAHASIA_RFC, waktu).len(), 6);
        }
    }

    #[test]
    fn sukses_identitas_masuk_totp_vektor_rfc4226() {
        let harapan = [
            "755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489",
        ];
        for (hitungan, kode) in harapan.iter().enumerate() {
            assert_eq!(kode_hotp(RAHASIA_RFC, hitungan as u64, 6), *kode);
        }
    }

    #[test]
    fn sukses_identitas_masuk_totp_jendela_toleransi() {
        let waktu = 1_234_567_890;
        let kode = kode_totp(RAHASIA_RFC, waktu);

        assert!(verifikasi(RAHASIA_RFC, &kode, waktu));
        // Satu langkah sebelum/sesudah masih diterima.
        assert!(verifikasi(RAHASIA_RFC, &kode, waktu + 30));
        assert!(verifikasi(RAHASIA_RFC, &kode, waktu - 30));
        // Dua langkah di luar jendela ditolak.
        assert!(!verifikasi(RAHASIA_RFC, &kode, waktu + 60));
    }

    #[test]
    fn gagal_identitas_masuk_totp_kode_salah() {
        let waktu = 1_234_567_890;
        let kode = kode_totp(RAHASIA_RFC, waktu);
        let salah = if kode == "000000" { "111111" } else { "000000" };

        assert!(!verifikasi(RAHASIA_RFC, salah, waktu));
        assert!(!verifikasi(RAHASIA_RFC, "", waktu));
        assert!(!verifikasi(RAHASIA_RFC, "abcdef", waktu));
    }

    #[test]
    fn sukses_identitas_masuk_totp_base32_bolak_balik() {
        for data in [b"".as_slice(), b"f", b"fo", b"foo", b"foob", b"fooba", b"foobar"] {
            let sandi = base32_encode(data);
            assert_eq!(base32_decode(&sandi).as_deref(), Some(data), "{sandi}");
        }
        // Contoh resmi RFC 4648 §10.
        assert_eq!(base32_encode(b"foobar"), "MZXW6YTBOI");
        assert_eq!(base32_decode("MZXW6YTBOI======").as_deref(), Some(b"foobar".as_slice()));
        assert_eq!(base32_decode("mzxw6ytboi").as_deref(), Some(b"foobar".as_slice()));
    }

    #[test]
    fn gagal_identitas_masuk_totp_base32_tidak_valid() {
        assert_eq!(base32_decode("MZXW6YTBO1"), None);
        assert_eq!(base32_decode("A"), None);
    }
}
