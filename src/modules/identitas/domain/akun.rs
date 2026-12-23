//! Aturan akun pengguna (tabel `users`): normalisasi email, keputusan masuk/ganti sandi,
//! validasi field profil, peran yang boleh dipilih, paginasi daftar, dan format CSV ekspor.
//!
//! Peran di sini adalah konstanta string; enum `Role` di lapisan model adalah satu-satunya
//! definisi bertipe dan teks serialisasinya wajib sama dengan konstanta ini (diuji di
//! `tests/identitas`). Umur/jumlah di sini murni angka dan teks — tanpa I/O.

/// Peran bawaan akun baru.
pub const PERAN_SISWA: &str = "student";
/// Peran pengajar/mentor.
pub const PERAN_MENTOR: &str = "mentor";
/// Peran pembuat kursus (setara mentor untuk panel kursus).
pub const PERAN_PEMBUAT: &str = "creator";
/// Peran penulis artikel.
pub const PERAN_PENULIS: &str = "writer";
/// Peran pengelola.
pub const PERAN_ADMIN: &str = "admin";

/// Pesan balasan pemulihan yang sama untuk semua hasil (anti-enumerasi akun, paritas lama).
pub const PESAN_PEMULIHAN: &str = "Jika email terdaftar, kode pemulihan akan dikirim. Periksa juga folder spam.";

/// Email dinormalisasi: potong spasi pinggir dan huruf kecil (paritas `lowercase: true` lama).
pub fn normalisasi_email(email: &str) -> String {
    email.trim().to_lowercase()
}

/// Keputusan akhir masuk setelah kredensial diperiksa pemanggil.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeputusanMasuk {
    /// Sandi cocok dan akun aktif.
    Boleh,
    /// Sandi salah atau akun tidak ada (pesan untuk pengguna sengaja disamakan).
    KredensialSalah,
    /// Sandi cocok tetapi akun dinonaktifkan.
    AkunNonaktif,
}

/// Urutan lama dipertahankan: sandi diperiksa dulu; akun nonaktif hanya terungkap bila
/// sandi benar, supaya percobaan sandi salah tidak membocorkan status akun.
pub fn keputusan_masuk(sandi_cocok: bool, is_active: bool) -> KeputusanMasuk {
    if !sandi_cocok {
        KeputusanMasuk::KredensialSalah
    } else if !is_active {
        KeputusanMasuk::AkunNonaktif
    } else {
        KeputusanMasuk::Boleh
    }
}

/// Boleh mengganti sandi? Akun yang sandinya belum pernah diatur sendiri (akun Google
/// murni, `passwordSet=false`) boleh langsung mengatur tanpa sandi lama (paritas lama).
pub fn boleh_ganti_sandi(password_set: bool, sandi_lama_cocok: bool) -> bool {
    !password_set || sandi_lama_cocok
}

/// Boleh meminta kode pemulihan baru? Selain batas kode aktif per email, akun harus ada
/// dan aktif; pemanggil tetap menjawab generik dalam semua kasus (anti-enumerasi).
pub fn boleh_minta_pemulihan(jumlah_kode_pulih_aktif: i64, ada_pengguna: bool, pengguna_aktif: bool) -> bool {
    jumlah_kode_pulih_aktif < 3 && ada_pengguna && pengguna_aktif
}

/// Sandi pengguna: 8–72 bita (72 adalah batas bcrypt; dihitung bita, bukan karakter).
pub fn sandi_valid(sandi: &str) -> bool {
    (8..=72).contains(&sandi.len())
}

/// Nama: 2–80 karakter setelah spasi pinggir dipotong pemanggil (paritas Zod lama).
pub fn nama_valid(nama: &str) -> bool {
    (2..=80).contains(&nama.chars().count())
}

/// Bio: maksimal 400 karakter (boleh kosong).
pub fn bio_valid(bio: &str) -> bool {
    bio.chars().count() <= 400
}

/// Avatar: kosong, URL `http://`/`https://`, atau key media berpola `<bucket>/<path>`
/// (paritas regex lama: bucket diawali huruf kecil lalu huruf kecil/angka/strip).
/// Maksimal 500 karakter.
pub fn avatar_valid(avatar: &str) -> bool {
    if avatar.chars().count() > 500 {
        return false;
    }
    if avatar.is_empty() || avatar.starts_with("https://") || avatar.starts_with("http://") {
        return true;
    }
    let Some((bucket, path)) = avatar.split_once('/') else {
        return false;
    };
    let bucket_valid = bucket.chars().next().is_some_and(|c| c.is_ascii_lowercase())
        && bucket
            .chars()
            .skip(1)
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    let path_valid = !path.is_empty()
        && path
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '/' | '-'));
    bucket_valid && path_valid
}

/// Peran yang boleh dipilih pendaftar publik: hanya siswa (paritas `z.literal('student')`).
pub fn peran_boleh_daftar_publik(peran: &str) -> bool {
    peran == PERAN_SISWA
}

/// Peran yang boleh dibuat admin: siswa, mentor, pembuat kursus, atau penulis —
/// admin tidak dibuat dari formulir (paritas `adminCreateUserSchema`), akun admin
/// pertama datang dari seeder.
pub fn peran_boleh_dibuat_admin(peran: &str) -> bool {
    matches!(peran, PERAN_SISWA | PERAN_MENTOR | PERAN_PEMBUAT | PERAN_PENULIS)
}

/// Peran apa pun yang dikenal sistem.
pub fn peran_valid(peran: &str) -> bool {
    matches!(
        peran,
        PERAN_SISWA | PERAN_MENTOR | PERAN_PEMBUAT | PERAN_PENULIS | PERAN_ADMIN
    )
}

/// Kata pencarian daftar pengguna: maksimal 80 karakter (paritas query lama).
pub fn pencarian_valid(kata: &str) -> bool {
    kata.chars().count() <= 80
}

/// Normalisasi paginasi: halaman minimal 1; limit 1–100 dengan bawaan 20 (paritas lama).
pub fn normalisasi_pagiasi(page: Option<i64>, limit: Option<i64>) -> (i64, i64) {
    let halaman = page.unwrap_or(1).max(1);
    let batas = limit.unwrap_or(20).clamp(1, 100);
    (halaman, batas)
}

/// Satu baris ekspor CSV pengguna (tanpa hash/field sensitif, paritas header lama).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct BarisEkspor<'a> {
    pub id: u64,
    pub name: &'a str,
    pub email: &'a str,
    pub role: &'a str,
    pub is_active: bool,
    pub created_at: &'a str,
}

/// Header CSV ekspor (paritas lama).
pub const HEADER_EKSPOR: &str = "id,name,email,role,isActive,createdAt";

/// Satu field CSV: selalu dikutip, tanda kutip di dalamnya digandakan (paritas lama).
fn field_csv(nilai: &str) -> String {
    format!("\"{}\"", nilai.replace('"', "\"\""))
}

/// Seluruh berkas CSV ekspor dari baris-barisnya (header + satu baris per pengguna).
pub fn buat_csv(baris: &[BarisEkspor<'_>]) -> String {
    let mut teks = String::from(HEADER_EKSPOR);
    for baris in baris {
        teks.push('\n');
        let field: [String; 6] = [
            baris.id.to_string(),
            baris.name.to_owned(),
            baris.email.to_owned(),
            baris.role.to_owned(),
            baris.is_active.to_string(),
            baris.created_at.to_owned(),
        ];
        teks.push_str(&field.iter().map(|nilai| field_csv(nilai)).collect::<Vec<_>>().join(","));
    }
    teks
}
