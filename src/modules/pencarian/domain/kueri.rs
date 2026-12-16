//! Parameter pencarian kursus publik dan turunannya: kueri mesin pencari
//! (spesifikasi bertipe, dapat di-hash) serta saringan fallback SQL.
//! Murni: hanya std dan kernel.

use crate::kernel::galat::{Galat, JenisGalat};

/// Halaman bawaan bila `page` tidak dikirim (perilaku lama).
pub const HALAMAN_AWAL: u64 = 1;
/// Ukuran halaman bawaan bila `limit` tidak dikirim (perilaku lama).
pub const BATAS_AWAL: u64 = 12;
/// Ukuran halaman terbesar yang diterima (perilaku lama).
pub const BATAS_MAKS: u64 = 50;
/// Jendela hasil terdalam yang boleh diminta (perilaku lama: 10.000).
pub const JENDELA_MAKS: u64 = 10_000;
/// Panjang kata pencarian terbesar (perilaku lama).
pub const PANJANG_KATA_MAKS: usize = 120;

/// Urutan hasil yang diminta pemakai.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub enum Urutan {
    /// Paling baru.
    #[default]
    Terbaru,
    /// Paling populer (jumlah siswa terbanyak).
    Populer,
}

impl Urutan {
    /// Teks parameter lama; nilai tak dikenal dianggap `Terbaru` oleh pemanggil
    /// yang sudah memvalidasi nilai saat masuk.
    pub fn dari_str(teks: &str) -> Self {
        if teks == "popular" {
            Urutan::Populer
        } else {
            Urutan::Terbaru
        }
    }

    /// Teks parameter lama.
    pub fn as_str(&self) -> &'static str {
        match self {
            Urutan::Terbaru => "newest",
            Urutan::Populer => "popular",
        }
    }
}

/// Urutan hasil pada kueri mesin pencari (cabang `sort` lama).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum UrutanEs {
    /// Skor relevansi (kata pencarian tanpa `sort=newest`).
    Skor,
    /// Tanggal buat menurun.
    Terbaru,
    /// Jumlah siswa menurun.
    Populer,
}

/// Parameter pencarian mentah dari pemanggil (handler).
#[derive(Clone, Debug, Default, PartialEq, Eq, Hash)]
pub struct PermintaanPencarian {
    pub q: Option<String>,
    pub category_id: Option<u64>,
    pub free_only: bool,
    pub difficulty: Option<String>,
    pub language: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
    pub sort: Option<Urutan>,
}

/// Parameter pencarian yang sudah dinormalisasi (bawaan + batas lama).
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct PermintaanNormal {
    pub q: Option<String>,
    pub category_id: Option<u64>,
    pub free_only: bool,
    pub difficulty: Option<String>,
    pub language: Option<String>,
    pub page: u64,
    pub limit: u64,
    pub sort: Option<Urutan>,
}

impl PermintaanNormal {
    /// Offset baris pertama halaman ini.
    pub fn offset(&self) -> u64 {
        (self.page - 1) * self.limit
    }

    /// Urutan pada kueri mesin pencari, mengikuti cabang lama persis:
    /// `popular` -> jumlah siswa; ada kata dan bukan `newest` -> skor;
    /// selain itu tanggal buat.
    pub fn urutan_es(&self) -> UrutanEs {
        if self.sort == Some(Urutan::Populer) {
            UrutanEs::Populer
        } else if self.q.is_some() && self.sort != Some(Urutan::Terbaru) {
            UrutanEs::Skor
        } else {
            UrutanEs::Terbaru
        }
    }
}

/// Normalisasi parameter mentah: trim kata kosong, bawaan halaman/ukuran,
/// dan penolakan jendela hasil di luar batas lama.
pub fn normalisasi(permintaan: &PermintaanPencarian) -> Result<PermintaanNormal, Galat> {
    let q = permintaan
        .q
        .as_deref()
        .map(str::trim)
        .filter(|teks| !teks.is_empty())
        .map(str::to_owned);
    if q.as_deref()
        .is_some_and(|teks| teks.chars().count() > PANJANG_KATA_MAKS)
    {
        return Err(Galat::baru(
            JenisGalat::TidakValid,
            "Kata pencarian maksimal 120 karakter",
        ));
    }
    let page = permintaan.page.unwrap_or(HALAMAN_AWAL).max(1);
    let limit = permintaan.limit.unwrap_or(BATAS_AWAL).clamp(1, BATAS_MAKS);
    // `page` saja di atas jendela sudah pasti melanggar (limit >= 1); cek ini
    // juga menjaga perkalian di bawah dari luapan.
    if page > JENDELA_MAKS || (page - 1) * limit + limit > JENDELA_MAKS {
        return Err(Galat::baru(
            JenisGalat::TidakValid,
            "Persempit pencarian untuk melihat hasil setelah 10.000 kursus",
        ));
    }
    Ok(PermintaanNormal {
        q,
        category_id: permintaan.category_id,
        free_only: permintaan.free_only,
        difficulty: permintaan.difficulty.clone(),
        language: permintaan.language.clone(),
        page,
        limit,
        sort: permintaan.sort,
    })
}

/// Spesifikasi kueri mesin pencari: bentuk bertipe dari badan pencarian lama,
/// sebelum diterjemahkan ke JSON oleh lapisan aksi.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct KueriEs {
    /// Baris awal (`from`).
    pub dari: u64,
    /// Ukuran halaman (`size`).
    pub ukuran: u64,
    /// Kata pencarian; kosong berarti cocokkan semua.
    pub q: Option<String>,
    pub category_id: Option<u64>,
    pub free_only: bool,
    pub difficulty: Option<String>,
    pub language: Option<String>,
    pub urutan: UrutanEs,
}

/// Bangun spesifikasi kueri mesin pencari dari parameter ternormalisasi.
pub fn bangun_kueri_es(normal: &PermintaanNormal) -> KueriEs {
    KueriEs {
        dari: normal.offset(),
        ukuran: normal.limit,
        q: normal.q.clone(),
        category_id: normal.category_id,
        free_only: normal.free_only,
        difficulty: normal.difficulty.clone(),
        language: normal.language.clone(),
        urutan: normal.urutan_es(),
    }
}

/// Spesifikasi saringan fallback SQL: padanan persis saringan lama yang
/// diterapkan ke baris kursus terbit saat mesin pencari tidak tersedia.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct SaringanFallback {
    /// Kata pencarian pada judul/ringkasan (case-insensitive).
    pub q: Option<String>,
    pub category_id: Option<u64>,
    /// Hanya kursus berharga nol.
    pub free_only: bool,
    pub difficulty: Option<String>,
    pub language: Option<String>,
    /// Urutkan jumlah siswa menurun; selain itu tanggal buat menurun.
    pub populer: bool,
    pub offset: u64,
    pub limit: u64,
}

/// Turunkan spesifikasi saringan fallback dari parameter ternormalisasi.
pub fn saringan_fallback(normal: &PermintaanNormal) -> SaringanFallback {
    SaringanFallback {
        q: normal.q.clone(),
        category_id: normal.category_id,
        free_only: normal.free_only,
        difficulty: normal.difficulty.clone(),
        language: normal.language.clone(),
        populer: normal.sort == Some(Urutan::Populer),
        offset: normal.offset(),
        limit: normal.limit,
    }
}
