//! Definisi indeks mesin pencari: nama versi, topologi, dan properti
//! pemetaan, diport dari kode lama. Murni: hanya std dan kernel.

/// Nama alias indeks bawaan (perilaku lama).
pub const INDEKS_AWAL: &str = "lms-courses";
/// Node bawaan bila env kosong (perilaku lama). Literal dipecah agar
/// pemindai batas modul tidak salah memotong baris pada `//`.
pub const NODE_AWAL: &str = concat!("http:/", "/127.0.0.1:9200");
/// Jumlah shard bawaan (perilaku lama).
pub const SHARDS_AWAL: u64 = 1;
/// Jumlah replika bawaan (perilaku lama).
pub const REPLIKAS_AWAL: u64 = 0;
/// Interval refresh bawaan (perilaku lama).
pub const REFRESH_AWAL: &str = "1s";
/// Interval sinkron berkala bawaan (perilaku lama).
pub const INTERVAL_AWAL_MS: u64 = 3_600_000;
/// Interval sinkron terkecil yang diterima (perilaku lama).
pub const INTERVAL_MIN_MS: u64 = 1_000;

/// Nama analisis pencarian khusus (`course_search` lama).
pub const ANALYZER_PENCARIAN: &str = "course_search";

/// Rantai filter analisis pencarian, urut persis lama.
pub const FILTER_ANALISIS: &[&str] = &["lowercase", "indonesian_stop", "indonesian_stemmer", "course_synonyms"];

/// Nama indeks versi baru di bawah alias: `{alias}-v-{ms}-{sufiks}`
/// (bentuk nama versi lama persis).
pub fn nama_indeks_versi(basis: &str, sekarang_ms: u64, sufiks: &str) -> String {
    format!("{basis}-v-{sekarang_ms}-{sufiks}")
}

/// Interval sinkron yang berlaku: nilai env yang sah (>= 1 detik),
/// selain itu bawaan satu jam (perilaku lama).
pub fn interval_valid_ms(nilai: Option<u64>) -> u64 {
    match nilai {
        Some(ms) if ms >= INTERVAL_MIN_MS => ms,
        _ => INTERVAL_AWAL_MS,
    }
}

/// Topologi indeks: shard, replika, dan interval refresh.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DefinisiIndeks {
    pub shards: u64,
    pub replicas: u64,
    pub refresh_interval: String,
}

/// Topologi indeks dengan bawaan lama untuk nilai yang tidak dipasok.
pub fn definisi_indeks(shards: Option<u64>, replicas: Option<u64>, refresh_interval: Option<&str>) -> DefinisiIndeks {
    DefinisiIndeks {
        shards: shards.unwrap_or(SHARDS_AWAL),
        replicas: replicas.unwrap_or(REPLIKAS_AWAL),
        refresh_interval: refresh_interval
            .filter(|teks| !teks.is_empty())
            .unwrap_or(REFRESH_AWAL)
            .to_owned(),
    }
}

/// Satu properti pemetaan indeks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PropertiIndeks {
    pub nama: &'static str,
    pub jenis: &'static str,
    pub analyzer: Option<&'static str>,
    pub search_analyzer: Option<&'static str>,
    /// Nilai `index` eksplisit bila ada (selain bawaan true).
    pub terindeks: Option<bool>,
}

const fn polos(nama: &'static str, jenis: &'static str) -> PropertiIndeks {
    PropertiIndeks {
        nama,
        jenis,
        analyzer: None,
        search_analyzer: None,
        terindeks: None,
    }
}

/// Properti pemetaan indeks, urut dan isi persis definisi lama.
pub const PROPERTI_INDEKS: &[PropertiIndeks] = &[
    polos("id", "keyword"),
    PropertiIndeks {
        nama: "title",
        jenis: "text",
        analyzer: Some("indonesian"),
        search_analyzer: Some(ANALYZER_PENCARIAN),
        terindeks: None,
    },
    PropertiIndeks {
        nama: "summary",
        jenis: "text",
        analyzer: Some("indonesian"),
        search_analyzer: Some(ANALYZER_PENCARIAN),
        terindeks: None,
    },
    PropertiIndeks {
        nama: "description",
        jenis: "text",
        analyzer: Some("indonesian"),
        search_analyzer: Some(ANALYZER_PENCARIAN),
        terindeks: None,
    },
    polos("mentorName", "text"),
    polos("categoryName", "text"),
    polos("categoryId", "keyword"),
    polos("status", "keyword"),
    polos("slug", "keyword"),
    polos("price", "integer"),
    polos("currency", "keyword"),
    polos("isFree", "boolean"),
    polos("difficulty", "keyword"),
    polos("language", "keyword"),
    polos("studentsCount", "integer"),
    polos("ratingAvg", "double"),
    polos("ratingCount", "integer"),
    PropertiIndeks {
        nama: "thumbnailKey",
        jenis: "keyword",
        analyzer: None,
        search_analyzer: None,
        terindeks: Some(false),
    },
    polos("featured", "boolean"),
    polos("createdAt", "date"),
];
