use laravel::event::Event;

/// Kursus berubah (dibuat, diubah, dihapus, transisi status, atau counter).
/// Pendengar menyinkronkan satu kursus itu ke indeks pencarian.
#[derive(Event)]
pub struct KursusBerubah {
    pub course_id: u64,
}

/// Peserta baru terdaftar di kursus. Dikirim hanya saat baris enrollment
/// benar-benar dibuat (bukan saat sudah ada), dari pendengar model
/// `Created<Enrollment>`.
#[derive(Event)]
pub struct KursusDiikuti {
    pub enrollment_id: u64,
    pub user_id: u64,
    pub course_id: u64,
    pub source: String,
}

/// Aksi admin pada akun pengguna yang wajib diaudit.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AksiPenggunaAdmin {
    Buat,
    Ubah,
}

impl AksiPenggunaAdmin {
    /// Nama aksi audit, sama dengan aplikasi lama.
    pub fn sebagai_str(self) -> &'static str {
        match self {
            Self::Buat => "user.create",
            Self::Ubah => "user.update",
        }
    }
}

/// Admin membuat atau mengubah akun pengguna. Modul identitas tidak boleh
/// mengimpor modul pengaturan (arah dependensi), jadi audit dicatat
/// pendengar event ini.
#[derive(Event)]
pub struct PenggunaDikelolaAdmin {
    pub aktor_id: u64,
    pub aktor_peran: String,
    pub aksi: AksiPenggunaAdmin,
    pub target_id: u64,
    pub meta: serde_json::Value,
}
