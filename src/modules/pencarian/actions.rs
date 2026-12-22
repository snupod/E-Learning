//! Kasus pakai modul pencarian. Handler menerjemahkan HTTP menjadi panggilan
//! ke sini; aturan murni ada di `domain`.
//!
//! Mesin pencari dibicarai lewat REST memakai HTTP client framework (tanpa
//! dependensi baru). Keadaan pemutus sirkuit disimpan di cache framework
//! (store database) agar dibagi antarproses, bukan memori proses seperti
//! layanan lama. Kursus dan kategorinya dibaca lewat API publik modul
//! katalog (model publik + actions), URL thumbnail lewat kontrak penyimpan.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use laravel::cache;
use laravel::http::client::{self, PendingRequest, Response};
use laravel::stream::TryStreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::domain::{
    DefinisiIndeks, DokumenIndeks, FaktaKursusDokumen, KueriEs, Pemutus, PermintaanNormal, PermintaanPencarian,
    SaringanFallback, UrutanEs, bangun_kueri_es, buat_dokumen, definisi_indeks, interval_valid_ms, nama_indeks_versi,
    normalisasi, saringan_fallback,
};
use crate::adaptor::galat::dari_galat_framework;
use crate::config::pencarian::Pencarian;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::actions as identitas_actions;
use crate::modules::katalog::actions as katalog;
use crate::modules::katalog::models::Course;

type Hasil<T> = Result<T, Galat>;

/// Batas waktu satu panggilan HTTP ke mesin pencari (lama: 5 detik).
const WAKTU_ES: Duration = Duration::from_secs(5);
/// Kunci keadaan pemutus di cache framework.
const KUNCI_PEMUTUS: &str = "pencarian:pemutus";
/// Umur simpanan keadaan pemutus di cache (sehari; setelah itu mulai baru).
const UMUR_PEMUTUS: Duration = Duration::from_secs(86_400);
/// Kunci serialisasi reindex di cache framework.
const KUNCI_REINDEX: &str = "pencarian:reindex";
/// Umur kunci reindex (reindex besar diberi ruang lega).
const UMUR_KUNCI_REINDEX: Duration = Duration::from_secs(1800);
/// Umur tautan thumbnail presigned (TTL playback lama).
const UMUR_THUMBNAIL_DETIK: u64 = 3600;
/// Ukuran batch bulk saat reindex (lama: 200).
const UKURAN_BATCH: u64 = 200;

fn sistem(galat: laravel::Error) -> Galat {
    Galat::baru(JenisGalat::Sistem, galat.to_string())
}

fn konflik(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::Konflik, pesan)
}

fn gagal_es(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::Sistem, pesan)
}

fn sekarang_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|durasi| durasi.as_millis() as u64)
        .unwrap_or(0)
}

/// Konfigurasi mesin pencari dari section config `Pencarian`
/// (`ES_NODE`, `ES_USERNAME`, `ES_PASSWORD`, `ES_INDEX_COURSES`, `ES_SHARDS`,
/// `ES_REPLICAS`, `ES_REFRESH_INTERVAL`), bawaan mengikuti konfigurasi lama
/// bila kosong.
struct KonfigurasiEs {
    node: String,
    kredensial: Option<(String, String)>,
    indeks: String,
    definisi: DefinisiIndeks,
}

/// Teks section opsional yang sudah di-trim; kosong/hilang menjadi None.
fn teks_opsional(nilai: Option<&str>) -> Option<String> {
    nilai.map(str::trim).filter(|teks| !teks.is_empty()).map(str::to_owned)
}

fn konfigurasi() -> KonfigurasiEs {
    let config = laravel::config();
    let pencarian: &Pencarian = config.section();
    let node = teks_opsional(pencarian.node.as_deref());
    let indeks = teks_opsional(pencarian.index_courses.as_deref());
    let refresh = teks_opsional(pencarian.refresh_interval.as_deref());
    let pengguna = teks_opsional(pencarian.username.as_deref());
    let sandi = teks_opsional(pencarian.password.as_deref());
    KonfigurasiEs {
        node: node.map_or_else(
            || super::domain::NODE_AWAL.to_owned(),
            |node| node.trim_end_matches('/').to_owned(),
        ),
        kredensial: pengguna.zip(sandi),
        indeks: indeks.unwrap_or_else(|| super::domain::INDEKS_AWAL.to_owned()),
        definisi: definisi_indeks(pencarian.shards, pencarian.replicas, refresh.as_deref()),
    }
}

/// Interval sinkron berkala yang berlaku (milidetik) dari env
/// `ES_SYNC_INTERVAL_MS`; dipakai penjadwalan.
///
/// Residu yang disengaja: penjadwalan didaftarkan saat konfigurasi aplikasi
/// (macro `#[schedule::tasks]`), ketika context config belum ada sehingga
/// `laravel::config()` panic — sama seperti throttle rute. Baca dari
/// `Env::from_process` (process + `.env`); lihat CATATAN config-section.
pub fn interval_sinkron_ms() -> u64 {
    let nilai = laravel::config::Env::from_process()
        .get::<String>("ES_SYNC_INTERVAL_MS")
        .and_then(|teks| teks.trim().parse::<u64>().ok());
    interval_valid_ms(nilai)
}

fn url_es(konfigurasi: &KonfigurasiEs, path: &str) -> String {
    format!("{}/{}", konfigurasi.node, path.trim_start_matches('/'))
}

/// Permintaan ES dengan basic auth bila `ES_USERNAME`/`ES_PASSWORD` diisi.
fn minta_es(konfigurasi: &KonfigurasiEs, minta: PendingRequest) -> PendingRequest {
    match &konfigurasi.kredensial {
        Some((pengguna, sandi)) => minta.basic_auth(pengguna, sandi),
        None => minta,
    }
}

fn pastikan_sukses(respon: &Response, konteks: &str) -> Hasil<()> {
    if respon.successful() {
        Ok(())
    } else {
        Err(gagal_es(format!("Elasticsearch gagal {konteks}: {}", respon.status())))
    }
}

// ---------------------------------------------------------------------------
// DTO hasil
// ---------------------------------------------------------------------------

/// Kartu satu hasil pencarian. Bentuk JSON meniru kartu lama persis,
/// termasuk `thumbnailUrl` presigned dan `highlight` apa adanya.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KartuHasil {
    pub id: String,
    pub title: String,
    pub slug: String,
    pub summary: String,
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
    pub featured: bool,
    pub created_at: String,
    pub has_thumbnail: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub highlight: Option<Value>,
}

/// Satu keranjang facet kategori.
#[derive(Clone, Debug, Serialize)]
pub struct FasetKategori {
    pub id: String,
    pub count: u64,
}

/// Facet hasil pencarian (per kategori + jumlah gratis).
#[derive(Clone, Debug, Serialize)]
pub struct FasetHasil {
    #[serde(rename = "categories")]
    pub kategori: Vec<FasetKategori>,
    pub free: u64,
}

/// Hasil pencarian lengkap; `source` bernilai `elasticsearch` atau `sql`.
#[derive(Clone, Debug, Serialize)]
pub struct HasilPencarian {
    pub items: Vec<KartuHasil>,
    pub total: u64,
    pub page: u64,
    pub limit: u64,
    pub facets: FasetHasil,
    pub source: &'static str,
}

fn kartu_dari_dokumen(dokumen: &DokumenIndeks, thumbnail_url: Option<String>, highlight: Option<Value>) -> KartuHasil {
    KartuHasil {
        id: dokumen.id.clone(),
        title: dokumen.title.clone(),
        slug: dokumen.slug.clone(),
        summary: dokumen.summary.clone(),
        price: dokumen.price,
        currency: dokumen.currency.clone(),
        status: dokumen.status.clone(),
        is_free: dokumen.is_free,
        students_count: dokumen.students_count,
        rating_avg: dokumen.rating_avg,
        rating_count: dokumen.rating_count,
        mentor_name: dokumen.mentor_name.clone(),
        category_name: dokumen.category_name.clone(),
        category_id: dokumen.category_id.clone(),
        difficulty: dokumen.difficulty.clone(),
        language: dokumen.language.clone(),
        featured: dokumen.featured,
        created_at: dokumen.created_at.clone(),
        has_thumbnail: !dokumen.thumbnail_key.is_empty(),
        thumbnail_url,
        highlight,
    }
}

/// Tautan presigned thumbnail; gagal menandatangani berarti tanpa tautan
/// (perilaku lama: kartu tetap terkirim tanpa `thumbnailUrl`).
async fn tautan_thumbnail(penyimpan: &dyn Penyimpan, kunci: &str) -> Option<String> {
    if kunci.is_empty() {
        return None;
    }
    penyimpan
        .presign_download(kunci, UMUR_THUMBNAIL_DETIK)
        .await
        .ok()
        .map(|tautan| tautan.url)
}

async fn kartu_penuh(penyimpan: &dyn Penyimpan, dokumen: &DokumenIndeks, highlight: Option<Value>) -> KartuHasil {
    let url = tautan_thumbnail(penyimpan, &dokumen.thumbnail_key).await;
    kartu_dari_dokumen(dokumen, url, highlight)
}

fn json_dokumen(dokumen: &DokumenIndeks) -> Value {
    json!({
        "id": dokumen.id,
        "title": dokumen.title,
        "slug": dokumen.slug,
        "summary": dokumen.summary,
        "description": dokumen.description,
        "price": dokumen.price,
        "currency": dokumen.currency,
        "status": dokumen.status,
        "isFree": dokumen.is_free,
        "studentsCount": dokumen.students_count,
        "ratingAvg": dokumen.rating_avg,
        "ratingCount": dokumen.rating_count,
        "mentorName": dokumen.mentor_name,
        "categoryName": dokumen.category_name,
        "categoryId": dokumen.category_id,
        "difficulty": dokumen.difficulty,
        "language": dokumen.language,
        "thumbnailKey": dokumen.thumbnail_key,
        "featured": dokumen.featured,
        "createdAt": dokumen.created_at,
    })
}

/// Dokumen indeks untuk sederet kursus: nama kategori dan nama mentor diambil
/// lewat API publik modul pemiliknya (satu kueri batch per jenis).
async fn dokumen_dari_kursus(baris: &[Course]) -> Hasil<Vec<DokumenIndeks>> {
    if baris.is_empty() {
        return Ok(Vec::new());
    }
    let mut ids: Vec<u64> = Vec::new();
    let mut mentor_ids: Vec<u64> = Vec::new();
    for kursus in baris {
        if let Some(id) = kursus.category_id
            && !ids.contains(&id)
        {
            ids.push(id);
        }
        if !mentor_ids.contains(&kursus.mentor_id) {
            mentor_ids.push(kursus.mentor_id);
        }
    }
    let nama: HashMap<u64, String> = katalog::kategori_berdasarkan_id(&ids)
        .await?
        .into_iter()
        .map(|kategori| (kategori.id, kategori.name))
        .collect();
    let nama_mentor = identitas_actions::nama_pengguna(&mentor_ids)
        .await
        .map_err(dari_galat_framework)?;
    Ok(baris
        .iter()
        .map(|kursus| {
            buat_dokumen(&FaktaKursusDokumen {
                id: kursus.id,
                title: kursus.title.clone(),
                slug: kursus.slug.clone(),
                summary: kursus.summary.clone(),
                description: kursus.description.clone(),
                price: kursus.price,
                currency: kursus.currency.clone(),
                status: kursus.status.clone(),
                students_count: kursus.students_count,
                rating_avg: kursus.rating_avg,
                rating_count: kursus.rating_count,
                mentor_name: nama_mentor.get(&kursus.mentor_id).cloned(),
                category_id: kursus.category_id,
                category_name: kursus.category_id.and_then(|id| nama.get(&id).cloned()),
                difficulty: kursus.difficulty.clone(),
                language: kursus.language.clone(),
                thumbnail_key: kursus.thumbnail_key.clone(),
                featured: kursus.featured,
                created_at: kursus.created_at.to_string(),
            })
        })
        .collect())
}

// ---------------------------------------------------------------------------
// Pemutus sirkuit di cache framework
// ---------------------------------------------------------------------------

async fn baca_pemutus() -> Pemutus {
    match cache::get::<Value>(KUNCI_PEMUTUS).await {
        Ok(Some(nilai)) => Pemutus {
            gagal_beruntun: nilai.get("gagal_beruntun").and_then(Value::as_u64).unwrap_or(0) as u32,
            terbuka_sampai_ms: nilai.get("terbuka_sampai_ms").and_then(Value::as_u64).unwrap_or(0),
        },
        _ => Pemutus::baru(),
    }
}

async fn simpan_pemutus(pemutus: &Pemutus) {
    let _ = cache::put(
        KUNCI_PEMUTUS,
        json!({
            "gagal_beruntun": pemutus.gagal_beruntun,
            "terbuka_sampai_ms": pemutus.terbuka_sampai_ms,
        }),
        UMUR_PEMUTUS,
    )
    .await;
}

// ---------------------------------------------------------------------------
// Cari kursus: mesin pencari -> pemutus -> fallback SQL
// ---------------------------------------------------------------------------

/// Cari kursus publik. Mesin pencari adalah jalur utama; bila pemutus
/// terbuka atau panggilan gagal, fallback SQL (model publik katalog)
/// melayani dengan saringan dan facet yang sama.
pub async fn cari_kursus(permintaan: &PermintaanPencarian, penyimpan: &dyn Penyimpan) -> Hasil<HasilPencarian> {
    let normal = normalisasi(permintaan)?;
    let sekarang = sekarang_ms();
    let mut pemutus = baca_pemutus().await;
    if pemutus.fallback_aktif(sekarang) {
        return fallback_sql(penyimpan, &normal).await;
    }
    match cari_es(&normal).await {
        Ok(mentah) => {
            pemutus.catat_sukses();
            simpan_pemutus(&pemutus).await;
            let mut items = Vec::with_capacity(mentah.hits.len());
            for hit in mentah.hits {
                items.push(kartu_penuh(penyimpan, &hit.dokumen, hit.highlight).await);
            }
            Ok(HasilPencarian {
                items,
                total: mentah.total,
                page: normal.page,
                limit: normal.limit,
                facets: mentah.facets,
                source: "elasticsearch",
            })
        }
        Err(_) => {
            pemutus.catat_gagal(sekarang);
            simpan_pemutus(&pemutus).await;
            fallback_sql(penyimpan, &normal).await
        }
    }
}

struct HitMentah {
    dokumen: DokumenIndeks,
    highlight: Option<Value>,
}

struct MentahEs {
    hits: Vec<HitMentah>,
    total: u64,
    facets: FasetHasil,
}

#[derive(Deserialize)]
struct ResponsEs {
    hits: HitsEs,
    aggregations: Option<AggsEs>,
}

#[derive(Deserialize)]
struct HitsEs {
    hits: Vec<HitEs>,
    total: Option<Value>,
}

#[derive(Deserialize)]
struct HitEs {
    #[serde(rename = "_source")]
    sumber: Option<DokumenEs>,
    highlight: Option<Value>,
}

#[derive(Deserialize)]
struct AggsEs {
    #[serde(rename = "categories")]
    kategori: Option<BucketsEs>,
    free: Option<FreeEs>,
}

#[derive(Deserialize)]
struct BucketsEs {
    buckets: Vec<BucketEs>,
}

#[derive(Deserialize)]
struct BucketEs {
    key: String,
    doc_count: u64,
}

#[derive(Deserialize)]
struct FreeEs {
    doc_count: u64,
}

/// Dokumen hasil mesin pencari apa adanya dari respons.
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct DokumenEs {
    id: String,
    title: String,
    slug: String,
    summary: String,
    price: i64,
    currency: String,
    status: String,
    is_free: bool,
    students_count: i64,
    rating_avg: f64,
    rating_count: i64,
    mentor_name: String,
    category_name: String,
    category_id: String,
    difficulty: String,
    language: String,
    thumbnail_key: String,
    featured: bool,
    created_at: String,
}

impl From<DokumenEs> for DokumenIndeks {
    fn from(dokumen: DokumenEs) -> Self {
        DokumenIndeks {
            id: dokumen.id,
            title: dokumen.title,
            slug: dokumen.slug,
            summary: dokumen.summary,
            description: String::new(),
            price: dokumen.price,
            currency: dokumen.currency,
            status: dokumen.status,
            is_free: dokumen.is_free,
            students_count: dokumen.students_count,
            rating_avg: dokumen.rating_avg,
            rating_count: dokumen.rating_count,
            mentor_name: dokumen.mentor_name,
            category_name: dokumen.category_name,
            category_id: dokumen.category_id,
            difficulty: dokumen.difficulty,
            language: dokumen.language,
            thumbnail_key: dokumen.thumbnail_key,
            featured: dokumen.featured,
            created_at: dokumen.created_at,
        }
    }
}

/// Badan pencarian mesin pencari dari spesifikasi domain (padanan
/// `buildSearchBody` lama persis).
fn badan_pencarian_es(kueri: &KueriEs) -> Value {
    let mut saring = vec![json!({ "term": { "status": "published" } })];
    if let Some(id) = kueri.category_id {
        saring.push(json!({ "term": { "categoryId": id.to_string() } }));
    }
    if kueri.free_only {
        saring.push(json!({ "term": { "isFree": true } }));
    }
    if let Some(tingkat) = &kueri.difficulty {
        saring.push(json!({ "term": { "difficulty": tingkat } }));
    }
    if let Some(bahasa) = &kueri.language {
        saring.push(json!({ "term": { "language": bahasa } }));
    }
    let must = match &kueri.q {
        Some(kata) => json!([{
            "multi_match": {
                "query": kata,
                "fields": ["title^3", "summary^2", "description", "categoryName", "mentorName"],
                "fuzziness": "AUTO",
            }
        }]),
        None => json!([{ "match_all": {} }]),
    };
    let urut = match kueri.urutan {
        UrutanEs::Populer => json!([{ "studentsCount": "desc" }, { "id": "asc" }]),
        UrutanEs::Skor => json!([{ "_score": { "order": "desc" } }, { "id": "asc" }]),
        UrutanEs::Terbaru => json!([{ "createdAt": "desc" }, { "id": "asc" }]),
    };
    json!({
        "from": kueri.dari,
        "size": kueri.ukuran,
        "track_total_hits": true,
        "_source": { "excludes": ["description"] },
        "query": { "bool": { "filter": saring, "must": must } },
        "sort": urut,
        "highlight": {
            "pre_tags": ["\u{E000}"],
            "post_tags": ["\u{E001}"],
            "fields": {
                "title": { "number_of_fragments": 0 },
                "summary": { "number_of_fragments": 0 },
            },
        },
        "aggs": {
            "categories": { "terms": { "field": "categoryId", "size": 1000 } },
            "free": { "filter": { "term": { "isFree": true } } },
        },
    })
}

async fn cari_es(normal: &PermintaanNormal) -> Hasil<MentahEs> {
    let konfigurasi = konfigurasi();
    let badan = badan_pencarian_es(&bangun_kueri_es(normal));
    let respon = minta_es(
        &konfigurasi,
        client::post(url_es(&konfigurasi, &format!("{}/_search", konfigurasi.indeks))),
    )
    .timeout(WAKTU_ES)
    .json(badan)
    .await
    .map_err(|galat| gagal_es(galat.to_string()))?;
    pastikan_sukses(&respon, "mencari")?;
    let respons: ResponsEs = respon.json().map_err(|galat| gagal_es(galat.to_string()))?;
    let total = match &respons.hits.total {
        Some(Value::Object(objek)) => objek.get("value").and_then(Value::as_u64).unwrap_or(0),
        Some(nilai) => nilai.as_u64().unwrap_or(0),
        None => 0,
    };
    let facets = FasetHasil {
        kategori: respons
            .aggregations
            .as_ref()
            .and_then(|aggs| aggs.kategori.as_ref())
            .map(|keranjang| {
                keranjang
                    .buckets
                    .iter()
                    .map(|bucket| FasetKategori {
                        id: bucket.key.clone(),
                        count: bucket.doc_count,
                    })
                    .collect()
            })
            .unwrap_or_default(),
        free: respons
            .aggregations
            .as_ref()
            .and_then(|aggs| aggs.free.as_ref())
            .map(|free| free.doc_count)
            .unwrap_or(0),
    };
    let hits = respons
        .hits
        .hits
        .into_iter()
        .filter_map(|hit| {
            hit.sumber.map(|sumber| HitMentah {
                dokumen: DokumenIndeks::from(sumber),
                highlight: hit.highlight,
            })
        })
        .collect();
    Ok(MentahEs { hits, total, facets })
}

/// Fallback SQL: saringan dan facet yang sama dengan jalur mesin pencari,
/// diterapkan pada model publik katalog. Kata pencarian cocok pada
/// judul/ringkasan tanpa membedakan huruf besar-kecil (padanan regex lama).
async fn fallback_sql(penyimpan: &dyn Penyimpan, normal: &PermintaanNormal) -> Hasil<HasilPencarian> {
    let saring: SaringanFallback = saringan_fallback(normal);
    let mut query = Course::query().filter(Course::status.eq("published"));
    if let Some(id) = saring.category_id {
        query = query.filter(Course::category_id.eq(id));
    }
    if saring.free_only {
        query = query.filter(Course::price.eq(0));
    }
    if let Some(tingkat) = &saring.difficulty {
        query = query.filter(Course::difficulty.eq(tingkat));
    }
    if let Some(bahasa) = &saring.language {
        query = query.filter(Course::language.eq(bahasa));
    }
    if let Some(kata) = &saring.q {
        query = query.filter(Course::title.contains(kata) | Course::summary.contains(kata));
    }
    let total = query.clone().count().await.map_err(sistem)?;
    let baris_ids: Vec<Option<u64>> = query.clone().pluck(Course::category_id).await.map_err(sistem)?;
    let mut hitung: HashMap<u64, u64> = HashMap::new();
    for id in baris_ids.into_iter().flatten() {
        *hitung.entry(id).or_default() += 1;
    }
    let mut keranjang: Vec<FasetKategori> = hitung
        .into_iter()
        .map(|(id, count)| FasetKategori {
            id: id.to_string(),
            count,
        })
        .collect();
    keranjang.sort_by(|a, b| a.id.cmp(&b.id));
    let gratis = query
        .clone()
        .filter(Course::price.eq(0))
        .count()
        .await
        .map_err(sistem)?;
    let terurut = if saring.populer {
        query
            .order_by(Course::students_count.desc())
            .order_by(Course::id.desc())
    } else {
        query.order_by(Course::created_at.desc()).order_by(Course::id.desc())
    };
    let baris = terurut
        .offset(saring.offset)
        .limit(saring.limit)
        .get()
        .await
        .map_err(sistem)?;
    let dokumen = dokumen_dari_kursus(&baris).await?;
    let mut items = Vec::with_capacity(dokumen.len());
    for dokumen in &dokumen {
        items.push(kartu_penuh(penyimpan, dokumen, None).await);
    }
    Ok(HasilPencarian {
        items,
        total,
        page: normal.page,
        limit: normal.limit,
        facets: FasetHasil {
            kategori: keranjang,
            free: gratis,
        },
        source: "sql",
    })
}

// ---------------------------------------------------------------------------
// Reindex penuh: indeks versi baru -> bulk -> tukar alias
// ---------------------------------------------------------------------------

fn badan_indeks_baru(konfigurasi: &KonfigurasiEs) -> Value {
    let mut properti = serde_json::Map::new();
    for properti_indeks in super::domain::PROPERTI_INDEKS {
        let mut isi = json!({ "type": properti_indeks.jenis });
        if let Some(analyzer) = properti_indeks.analyzer {
            isi["analyzer"] = json!(analyzer);
        }
        if let Some(analyzer) = properti_indeks.search_analyzer {
            isi["search_analyzer"] = json!(analyzer);
        }
        if let Some(terindeks) = properti_indeks.terindeks {
            isi["index"] = json!(terindeks);
        }
        properti.insert(properti_indeks.nama.to_owned(), isi);
    }
    json!({
        "settings": {
            "number_of_shards": konfigurasi.definisi.shards,
            "number_of_replicas": konfigurasi.definisi.replicas,
            "refresh_interval": konfigurasi.definisi.refresh_interval,
            "analysis": {
                "filter": {
                    "indonesian_stop": { "type": "stop", "stopwords": "_indonesian_" },
                    "indonesian_stemmer": { "type": "stemmer", "language": "indonesian" },
                    "course_synonyms": { "type": "synonym_graph", "synonyms": ["ajar, latih"] },
                },
                "analyzer": {
                    "course_search": {
                        "type": "custom",
                        "tokenizer": "standard",
                        "filter": super::domain::FILTER_ANALISIS,
                    },
                },
            },
        },
        "mappings": { "dynamic": "strict", "properties": properti },
    })
}

/// Nama indeks yang kini memegang alias, plus tanda indeks lama bernama
/// alias yang harus dihapus saat tukar alias (perilaku lama).
async fn alias_sebelumnya(konfigurasi: &KonfigurasiEs) -> Hasil<(Vec<String>, bool)> {
    let respon = minta_es(
        konfigurasi,
        client::get(url_es(konfigurasi, &format!("{}/_alias", konfigurasi.indeks))),
    )
    .timeout(WAKTU_ES)
    .await
    .map_err(|galat| gagal_es(galat.to_string()))?;
    if respon.status() == 404 {
        let warisan = minta_es(konfigurasi, client::get(url_es(konfigurasi, &konfigurasi.indeks)))
            .timeout(WAKTU_ES)
            .await
            .map(|respon| respon.successful())
            .unwrap_or(false);
        return Ok((Vec::new(), warisan));
    }
    pastikan_sukses(&respon, "membaca alias")?;
    let nilai: Value = respon.json().map_err(|galat| gagal_es(galat.to_string()))?;
    let nama = nilai
        .as_object()
        .map(|objek| objek.keys().cloned().collect())
        .unwrap_or_default();
    Ok((nama, false))
}

/// Bersihkan indeks versi yang gagal dibangun bila terbukti bukan pemegang
/// alias aktif; bila status alias tidak pasti, biarkan dan peringatkan
/// (perilaku lama). Tidak pernah menyentuh alias aktif.
async fn bersihkan_target(konfigurasi: &KonfigurasiEs, target: &str) {
    let respon = minta_es(
        konfigurasi,
        client::get(url_es(konfigurasi, &format!("{target}/_alias"))),
    )
    .timeout(WAKTU_ES)
    .await;
    match respon {
        Ok(respon) if respon.status() == 404 => {
            let _ = minta_es(konfigurasi, client::delete(url_es(konfigurasi, target)))
                .timeout(WAKTU_ES)
                .await;
        }
        Ok(respon) if respon.successful() => {
            if let Ok(nilai) = respon.json::<Value>() {
                let aktif = nilai.as_object().is_some_and(|objek| {
                    objek.values().any(|entri| {
                        entri
                            .get("aliases")
                            .and_then(|aliases| aliases.get(&konfigurasi.indeks))
                            .is_some()
                    })
                });
                if !aktif {
                    let _ = minta_es(konfigurasi, client::delete(url_es(konfigurasi, target)))
                        .timeout(WAKTU_ES)
                        .await;
                }
            }
        }
        _ => {
            tracing::warn!(
                target,
                "pembersihan indeks pencarian tertunda karena status alias belum pasti"
            );
        }
    }
}

/// Reindex penuh: bangun indeks versi baru dari seluruh kursus terbit
/// (batch 200 lewat model publik katalog), lalu tukar alias. Gagal di
/// tengah jalan membiarkan alias lama tetap aktif. Dua reindex tidak
/// berjalan bersamaan: kuncinya di cache framework.
pub async fn reindex_penuh() -> Hasil<u64> {
    let konfigurasi = konfigurasi();
    let kunci = cache::lock(KUNCI_REINDEX, UMUR_KUNCI_REINDEX).map_err(sistem)?;
    if !kunci.acquire().await.map_err(sistem)? {
        return Err(konflik("Reindex pencarian sedang berjalan"));
    }
    let hasil = bangun_indeks_baru(&konfigurasi).await;
    let _ = kunci.release().await;
    hasil
}

async fn bangun_indeks_baru(konfigurasi: &KonfigurasiEs) -> Hasil<u64> {
    let uuid = laravel::str::uuid().to_string();
    let sufiks = &uuid[..8];
    let target = nama_indeks_versi(&konfigurasi.indeks, sekarang_ms(), sufiks);
    let respon = minta_es(konfigurasi, client::put(url_es(konfigurasi, &target)))
        .timeout(WAKTU_ES)
        .json(badan_indeks_baru(konfigurasi))
        .await
        .map_err(|galat| gagal_es(galat.to_string()))?;
    pastikan_sukses(&respon, "membuat indeks baru")?;

    let mut tertukar = false;
    let hasil: Hasil<u64> = async {
        let mut jumlah: u64 = 0;
        let mut halaman = Course::query()
            .filter(Course::status.eq("published"))
            .chunk_by_id(UKURAN_BATCH);
        while let Some(baris) = halaman.try_next().await.map_err(sistem)? {
            if baris.is_empty() {
                continue;
            }
            let dokumen = dokumen_dari_kursus(&baris).await?;
            let mut ndjson = String::new();
            for dokumen in &dokumen {
                ndjson.push_str(&json!({ "index": { "_index": target, "_id": dokumen.id } }).to_string());
                ndjson.push('\n');
                ndjson.push_str(&json_dokumen(dokumen).to_string());
                ndjson.push('\n');
            }
            let respon = minta_es(
                konfigurasi,
                client::post(url_es(konfigurasi, &format!("{target}/_bulk"))),
            )
            .timeout(WAKTU_ES)
            .body(ndjson, "application/x-ndjson")
            .await
            .map_err(|galat| gagal_es(galat.to_string()))?;
            pastikan_sukses(&respon, "bulk index")?;
            let nilai: Value = respon.json().map_err(|galat| gagal_es(galat.to_string()))?;
            if nilai.get("errors").and_then(Value::as_bool) == Some(true) {
                return Err(gagal_es("Bulk index gagal; alias lama dipertahankan"));
            }
            jumlah += dokumen.len() as u64;
        }
        let respon = minta_es(
            konfigurasi,
            client::post(url_es(konfigurasi, &format!("{target}/_refresh"))),
        )
        .timeout(WAKTU_ES)
        .await
        .map_err(|galat| gagal_es(galat.to_string()))?;
        pastikan_sukses(&respon, "refresh indeks baru")?;

        let (sebelumnya, warisan) = alias_sebelumnya(konfigurasi).await?;
        let mut tindakan: Vec<Value> = Vec::new();
        for nama in &sebelumnya {
            tindakan.push(json!({ "remove": { "index": nama, "alias": konfigurasi.indeks } }));
        }
        if warisan {
            tindakan.push(json!({ "remove_index": { "index": konfigurasi.indeks } }));
        }
        tindakan.push(json!({
            "add": { "index": target, "alias": konfigurasi.indeks, "is_write_index": true }
        }));
        let respon = minta_es(konfigurasi, client::post(url_es(konfigurasi, "_aliases")))
            .timeout(WAKTU_ES)
            .json(json!({ "actions": tindakan }))
            .await
            .map_err(|galat| gagal_es(galat.to_string()))?;
        pastikan_sukses(&respon, "menukar alias")?;
        tertukar = true;

        let awalan = format!("{}-v-", konfigurasi.indeks);
        for nama in sebelumnya.iter().filter(|nama| nama.starts_with(&awalan)) {
            if minta_es(konfigurasi, client::delete(url_es(konfigurasi, nama)))
                .timeout(WAKTU_ES)
                .await
                .is_err()
            {
                tracing::warn!(index = %nama, "indeks versi lama belum terhapus");
            }
        }
        Ok(jumlah)
    }
    .await;
    if !tertukar {
        bersihkan_target(konfigurasi, &target).await;
    }
    hasil
}

/// Sinkronkan satu kursus ke indeks: terbit berarti indeks-atau-perbarui,
/// selain itu (termasuk tidak ditemukan) berarti hapus dari indeks.
/// Untuk pendengar event perubahan kursus oleh integrator; kegagalan
/// dilempar agar pemanggil mencatatnya (sinkron berkala menyusul).
pub async fn sinkronkan_satu_kursus(course_id: u64) -> Hasil<()> {
    let konfigurasi = konfigurasi();
    let kursus = Course::find(course_id).await.map_err(sistem)?;
    let dokumen = match kursus.as_ref().filter(|kursus| kursus.status == "published") {
        Some(kursus) => dokumen_dari_kursus(std::slice::from_ref(kursus))
            .await?
            .into_iter()
            .next(),
        None => None,
    };
    match dokumen {
        Some(dokumen) => {
            let respon = minta_es(
                &konfigurasi,
                client::put(url_es(
                    &konfigurasi,
                    &format!("{}/_doc/{course_id}", konfigurasi.indeks),
                )),
            )
            .query([("refresh", "wait_for"), ("require_alias", "true")])
            .timeout(WAKTU_ES)
            .json(json_dokumen(&dokumen))
            .await
            .map_err(|galat| gagal_es(galat.to_string()))?;
            pastikan_sukses(&respon, "mengindeks satu kursus")
        }
        None => {
            let respon = minta_es(
                &konfigurasi,
                client::delete(url_es(
                    &konfigurasi,
                    &format!("{}/_doc/{course_id}", konfigurasi.indeks),
                )),
            )
            .query([("refresh", "wait_for")])
            .timeout(WAKTU_ES)
            .await
            .map_err(|galat| gagal_es(galat.to_string()))?;
            if respon.successful() || respon.status() == 404 {
                Ok(())
            } else {
                Err(gagal_es(format!(
                    "Elasticsearch gagal menghapus satu kursus: {}",
                    respon.status()
                )))
            }
        }
    }
}

/// Probe kesehatan mesin pencari: benar bila node menjawab sukses.
pub async fn ping() -> bool {
    let konfigurasi = konfigurasi();
    minta_es(&konfigurasi, client::get(url_es(&konfigurasi, "")))
        .timeout(WAKTU_ES)
        .await
        .map(|respon| respon.successful())
        .unwrap_or(false)
}

/// Peringatan kegagalan sinkron berkala hanya sekali per masa gagal
/// (padanan `syncFailureWarned` lama).
static SINKRON_GAGAL_DIPERINGATKAN: AtomicBool = AtomicBool::new(false);

/// Tugas sinkron berkala: reindex penuh. Kegagalan ditelan (pencarian
/// memakai fallback SQL) dan diperingatkan sekali per masa gagal.
pub async fn sinkronkan_berkala() -> laravel::Result<()> {
    match reindex_penuh().await {
        Ok(_) => {
            SINKRON_GAGAL_DIPERINGATKAN.store(false, Ordering::Relaxed);
        }
        Err(galat) => {
            if !SINKRON_GAGAL_DIPERINGATKAN.swap(true, Ordering::Relaxed) {
                tracing::warn!(
                    error = %galat,
                    "sinkronisasi pencarian gagal; pencarian memakai fallback SQL"
                );
            }
        }
    }
    Ok(())
}
