//! Keputusan alur Google (paritas `loginWithGoogle` lama): profil terverifikasi masuk ke
//! akun yang tertaut subject-nya; email yang sudah punya akun lokal ditautkan lewat
//! challenge email (akses kotak surat wajib); akun baru HANYA dibuat pada mode daftar —
//! mode masuk tidak pernah membuat akun.
//!
//! Verifikasi ID-token-nya sendiri (tanda tangan, audience, nonce) ada di lapisan aksi;
//! di sini hanya keputusan atas profil yang sudah terverifikasi. `nonce_cocok` dan
//! kelengkapan profil diteruskan sebagai data supaya urutan penolakannya bisa diuji murni.

/// Mode tombol Google: halaman masuk (bawaan) atau halaman daftar.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ModeGoogle {
    Masuk,
    Daftar,
}

impl ModeGoogle {
    /// `"register"` → Daftar; semua nilai lain (termasuk kosong) → Masuk (bawaan lama).
    pub fn dari_str(mode: &str) -> Self {
        if mode == "register" { Self::Daftar } else { Self::Masuk }
    }
}

/// Profil Google yang sudah lolos verifikasi token oleh pemanggil.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProfilGoogle {
    pub subject: String,
    pub email: String,
    pub email_verified: bool,
    pub name: Option<String>,
    /// Nonce pada ID-token sama dengan nonce cookie sesi (diperiksa pemanggil).
    pub nonce_cocok: bool,
}

/// Keadaan akun yang relevan untuk keputusan, dibaca pemanggil dari database.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct KonteksAkunGoogle {
    /// Akun dengan `google_subject` ini ada: `Some(is_active)`.
    pub tertaut_subject: Option<bool>,
    /// Akun dengan email ini ada: `(is_active, google_subject)`.
    pub akun_email: Option<(bool, Option<String>)>,
}

/// Keputusan alur Google.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeputusanGoogle {
    /// Ada akun tertaut subject ini dan aktif — masukkan.
    MasukPenggunaAda,
    /// Email sudah punya akun lokal — tautkan lewat challenge email.
    TautkanMelaluiChallenge,
    /// Mode daftar dan email belum terdaftar — buat akun student terverifikasi.
    BuatAkunBaru,
    /// Nonce tidak cocok.
    TolakNonce,
    /// Subject/email kosong atau email belum terverifikasi Google.
    TolakProfil,
    /// Akun terkait nonaktif.
    TolakAkunNonaktif,
    /// Email sudah tertaut ke subject Google lain.
    TolakSubjectLain,
    /// Mode masuk tetapi email belum terdaftar (kebijakan lama: tidak membuat akun).
    TolakBelumTerdaftar,
}

/// Nilai keputusan dari profil terverifikasi dan keadaan akun (urutan paritas lama).
pub fn nilai(mode: ModeGoogle, profil: &ProfilGoogle, konteks: &KonteksAkunGoogle) -> KeputusanGoogle {
    if !profil.nonce_cocok {
        return KeputusanGoogle::TolakNonce;
    }
    if profil.subject.is_empty() || profil.email.is_empty() || !profil.email_verified {
        return KeputusanGoogle::TolakProfil;
    }
    if let Some(aktif) = konteks.tertaut_subject {
        return if aktif {
            KeputusanGoogle::MasukPenggunaAda
        } else {
            KeputusanGoogle::TolakAkunNonaktif
        };
    }
    if let Some((aktif, subject_lain)) = &konteks.akun_email {
        if !aktif {
            return KeputusanGoogle::TolakAkunNonaktif;
        }
        if let Some(subject_tercatat) = subject_lain
            && subject_tercatat != &profil.subject
        {
            return KeputusanGoogle::TolakSubjectLain;
        }
        return KeputusanGoogle::TautkanMelaluiChallenge;
    }
    match mode {
        ModeGoogle::Daftar => KeputusanGoogle::BuatAkunBaru,
        ModeGoogle::Masuk => KeputusanGoogle::TolakBelumTerdaftar,
    }
}

/// Nama kandidat akun Google baru: nama profil dipotong 80 karakter; bila kurang dari
/// 2 karakter, pakai bagian lokal email; bila tetap kurang, `"Pengguna Google"`
/// (paritas lama).
pub fn nama_kandidat(nama: Option<&str>, email: &str) -> String {
    let lokal = email.split('@').next().unwrap_or("").trim();
    let kandidat: String = nama
        .map(str::trim)
        .filter(|isi| !isi.is_empty())
        .unwrap_or(lokal)
        .chars()
        .take(80)
        .collect();
    if kandidat.chars().count() >= 2 {
        kandidat
    } else {
        "Pengguna Google".to_owned()
    }
}
