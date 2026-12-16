//! Bentuk dokumen indeks satu kursus: fakta kursus + kategori diterjemahkan
//! menjadi dokumen mesin pencari mengikuti layanan lama persis (termasuk
//! nilai bawaan untuk bidang kosong). Murni: hanya std dan kernel.

/// Mata uang bawaan saat kursus tidak menyatakannya (perilaku lama).
pub const MATA_UANG_DEFAULT: &str = "IDR";
/// Nama mentor bawaan bila mentor tidak ditemukan (perilaku lama).
pub const NAMA_MENTOR_DEFAULT: &str = "Mentor";
/// Nama kategori bawaan bila kategori tidak ditemukan (perilaku lama).
pub const NAMA_KATEGORI_DEFAULT: &str = "-";
/// Tingkat kesulitan bawaan (perilaku lama).
pub const KESULITAN_DEFAULT: &str = "beginner";
/// Bahasa bawaan (perilaku lama).
pub const BAHASA_DEFAULT: &str = "id";

/// Fakta satu kursus untuk membentuk dokumen indeks, apa adanya dari
/// pemilik data (kolom kosong dibiarkan kosong; bawaan diterapkan
/// [`buat_dokumen`]).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct FaktaKursusDokumen {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub summary: String,
    pub description: String,
    pub price: i64,
    pub currency: String,
    pub status: String,
    pub students_count: i64,
    pub rating_avg: f64,
    pub rating_count: i64,
    /// Nama mentor; `None` berarti tidak terjangkau pemanggil (bawaan lama).
    pub mentor_name: Option<String>,
    pub category_id: Option<u64>,
    /// Nama kategori; `None` berarti tidak ditemukan (bawaan lama `-`).
    pub category_name: Option<String>,
    pub difficulty: String,
    pub language: String,
    pub thumbnail_key: String,
    pub featured: bool,
    /// Cap waktu buat format ISO 8601.
    pub created_at: String,
}

/// Dokumen indeks satu kursus, bidang persis layanan lama.
#[derive(Clone, Debug, PartialEq)]
pub struct DokumenIndeks {
    pub id: String,
    pub title: String,
    pub slug: String,
    pub summary: String,
    pub description: String,
    pub price: i64,
    pub currency: String,
    pub status: String,
    pub is_free: bool,
    pub students_count: i64,
    pub rating_avg: f64,
    pub rating_count: i64,
    pub mentor_name: String,
    pub category_name: String,
    pub category_id: String,
    pub difficulty: String,
    pub language: String,
    pub thumbnail_key: String,
    pub featured: bool,
    pub created_at: String,
}

/// Bentuk dokumen indeks dari fakta kursus, menerapkan bawaan lama:
/// mata uang `IDR`, mentor `Mentor`, kategori `-`, tingkat `beginner`,
/// bahasa `id`, dan flag gratis dari harga nol.
pub fn buat_dokumen(fakta: &FaktaKursusDokumen) -> DokumenIndeks {
    DokumenIndeks {
        id: fakta.id.to_string(),
        title: fakta.title.clone(),
        slug: fakta.slug.clone(),
        summary: fakta.summary.clone(),
        description: fakta.description.clone(),
        price: fakta.price,
        currency: kosong_atau(&fakta.currency, MATA_UANG_DEFAULT),
        status: fakta.status.clone(),
        is_free: fakta.price == 0,
        students_count: fakta.students_count,
        rating_avg: fakta.rating_avg,
        rating_count: fakta.rating_count,
        mentor_name: fakta
            .mentor_name
            .as_deref()
            .filter(|teks| !teks.is_empty())
            .unwrap_or(NAMA_MENTOR_DEFAULT)
            .to_owned(),
        category_name: fakta
            .category_name
            .as_deref()
            .filter(|teks| !teks.is_empty())
            .unwrap_or(NAMA_KATEGORI_DEFAULT)
            .to_owned(),
        category_id: fakta.category_id.map(|id| id.to_string()).unwrap_or_default(),
        difficulty: kosong_atau(&fakta.difficulty, KESULITAN_DEFAULT),
        language: kosong_atau(&fakta.language, BAHASA_DEFAULT),
        thumbnail_key: fakta.thumbnail_key.clone(),
        featured: fakta.featured,
        created_at: fakta.created_at.clone(),
    }
}

fn kosong_atau(teks: &str, bawaan: &str) -> String {
    if teks.is_empty() {
        bawaan.to_owned()
    } else {
        teks.to_owned()
    }
}
