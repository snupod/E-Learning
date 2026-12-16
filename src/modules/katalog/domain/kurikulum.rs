//! Aturan kurikulum dan masukan kursus: jenis lecture/soal, syarat isi per
//! jenis, urutan default, validasi kuis, harga, poin, dan template sertifikat.

use crate::kernel::galat::{Galat, JenisGalat};

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Jenis lecture (`lectures.type`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum JenisLecture {
    #[default]
    Video,
    Article,
    Quiz,
    File,
    Discussion,
}

impl JenisLecture {
    pub const SEMUA: [JenisLecture; 5] = [
        JenisLecture::Video,
        JenisLecture::Article,
        JenisLecture::Quiz,
        JenisLecture::File,
        JenisLecture::Discussion,
    ];

    pub fn as_str(&self) -> &'static str {
        match self {
            JenisLecture::Video => "video",
            JenisLecture::Article => "article",
            JenisLecture::Quiz => "quiz",
            JenisLecture::File => "file",
            JenisLecture::Discussion => "discussion",
        }
    }

    pub fn dari_str(teks: &str) -> Option<JenisLecture> {
        JenisLecture::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Jenis soal kuis (`quiz_questions.question_type`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum JenisSoal {
    Mcq,
    Essay,
}

impl JenisSoal {
    pub const SEMUA: [JenisSoal; 2] = [JenisSoal::Mcq, JenisSoal::Essay];

    pub fn as_str(&self) -> &'static str {
        match self {
            JenisSoal::Mcq => "mcq",
            JenisSoal::Essay => "essay",
        }
    }

    pub fn dari_str(teks: &str) -> Option<JenisSoal> {
        JenisSoal::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Status artikel (`articles.status`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StatusArtikel {
    Draft,
    Published,
}

impl StatusArtikel {
    pub const SEMUA: [StatusArtikel; 2] = [StatusArtikel::Draft, StatusArtikel::Published];

    pub fn as_str(&self) -> &'static str {
        match self {
            StatusArtikel::Draft => "draft",
            StatusArtikel::Published => "published",
        }
    }

    pub fn dari_str(teks: &str) -> Option<StatusArtikel> {
        StatusArtikel::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Urutan baru: yang diminta bila ada, selain itu jumlah saudara (akhir).
pub fn urutan_baru(jumlah_saudara: i64, diminta: Option<i64>) -> i64 {
    diminta.unwrap_or(jumlah_saudara)
}

/// Syarat isi saat lecture dibuat (pesan meniru skema lama).
pub fn periksa_isi_lecture(
    jenis: JenisLecture,
    isi_artikel: Option<&str>,
    kunci_video: &str,
    kunci_materi: &str,
) -> Result<(), Galat> {
    match jenis {
        JenisLecture::Article if isi_artikel.is_none_or(|s| s.is_empty()) => {
            Err(tidak_valid("Materi artikel wajib punya isi"))
        }
        JenisLecture::Video if kunci_video.is_empty() => {
            Err(tidak_valid("Video wajib punya videoKey hasil presign upload"))
        }
        JenisLecture::File if kunci_materi.is_empty() => {
            Err(tidak_valid("File materi wajib punya materialKey hasil presign upload"))
        }
        _ => Ok(()),
    }
}

/// Harga: 0 (gratis) atau minimal Rp1.000, maksimal Rp10.000.000.
pub fn harga_valid(harga: i64) -> Result<(), Galat> {
    if !(0..=10_000_000).contains(&harga) {
        return Err(tidak_valid("Harga tidak valid"));
    }
    if harga != 0 && harga < 1000 {
        return Err(tidak_valid(
            "Harga kursus berbayar minimal Rp1.000; isi 0 untuk kursus gratis",
        ));
    }
    Ok(())
}

/// Poin learnings/requirements: jumlah item dan panjang tiap item.
pub fn periksa_poin(poin: &[String], maks_item: usize, maks_panjang: usize, label: &str) -> Result<(), Galat> {
    if poin.len() > maks_item {
        return Err(tidak_valid(format!("Maksimal {maks_item} poin {label}")));
    }
    for item in poin {
        let panjang = item.trim().chars().count();
        if !(2..=maks_panjang).contains(&panjang) {
            return Err(tidak_valid(format!(
                "Setiap poin {label} antara 2 dan {maks_panjang} karakter"
            )));
        }
    }
    Ok(())
}

/// Satu soal kuis dari mentor.
#[derive(Clone, Debug, PartialEq)]
pub struct SoalBaru {
    pub prompt: String,
    pub jenis: JenisSoal,
    pub opsi: Vec<String>,
    pub indeks_jawaban: Option<i64>,
}

/// Validasi konfigurasi kuis (pesan meniru skema lama).
pub fn periksa_kuis(lulus_minimum: i64, maks_percobaan: i64, soal: &[SoalBaru]) -> Result<(), Galat> {
    if !(10..=100).contains(&lulus_minimum) {
        return Err(tidak_valid("Nilai lulus antara 10 dan 100"));
    }
    if !(1..=10).contains(&maks_percobaan) {
        return Err(tidak_valid("Maksimal percobaan antara 1 dan 10"));
    }
    if soal.is_empty() || soal.len() > 50 {
        return Err(tidak_valid("Minimal satu pertanyaan, maksimal 50"));
    }
    for s in soal {
        if !(3..=500).contains(&s.prompt.trim().chars().count()) {
            return Err(tidak_valid("Pertanyaan antara 3 dan 500 karakter"));
        }
        if s.jenis == JenisSoal::Mcq {
            if !(2..=6).contains(&s.opsi.len()) {
                return Err(tidak_valid("Minimal 2 opsi, maksimal 6"));
            }
            match s.indeks_jawaban {
                Some(i) if i >= 0 && (i as usize) < s.opsi.len() => {}
                _ => return Err(tidak_valid("answerIndex melebihi jumlah opsi")),
            }
        }
    }
    Ok(())
}

/// Template sertifikat dengan posisi persen (0-100).
#[derive(Clone, Debug, PartialEq)]
pub struct TemplateSertifikat {
    pub image_key: String,
    pub nama_x: f64,
    pub nama_y: f64,
    pub kode_x: f64,
    pub kode_y: f64,
    pub nama_font_size: Option<f64>,
    pub kode_font_size: Option<f64>,
}

pub fn periksa_template(t: &TemplateSertifikat) -> Result<(), Galat> {
    if t.image_key.trim().is_empty() {
        return Err(tidak_valid("Key gambar tidak valid"));
    }
    for posisi in [t.nama_x, t.nama_y, t.kode_x, t.kode_y] {
        if !(0.0..=100.0).contains(&posisi) {
            return Err(tidak_valid("Posisi harus antara 0 dan 100"));
        }
    }
    if let Some(s) = t.nama_font_size
        && !(6.0..=120.0).contains(&s)
    {
        return Err(tidak_valid("Ukuran huruf nama antara 6 dan 120"));
    }
    if let Some(s) = t.kode_font_size
        && !(4.0..=80.0).contains(&s)
    {
        return Err(tidak_valid("Ukuran huruf kode antara 4 dan 80"));
    }
    Ok(())
}
