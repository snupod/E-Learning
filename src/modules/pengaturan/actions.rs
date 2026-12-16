//! Kasus pakai modul pengaturan: ambil/simpan halaman (+audit fire-and-forget),
//! daftar audit, kirim pesan kontak (simpan dulu, email best-effort), dan health agregat.

use std::sync::OnceLock;
use std::time::Instant;

use laravel::db;
use laravel::http::client;
use laravel::mail::{self, Message};
use laravel::model::{create, update};
use laravel::time::Timestamp;
use serde::Serialize;

use super::domain;
use super::models::{AuditLog, ContactMessage, Page};
use crate::adaptor::galat::dari_galat_framework;
use crate::config::pencarian::Pencarian;
use crate::config::penyimpanan::Penyimpanan;
use crate::config::probe::Probe;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::hasil::HasilProses;

/// Batas waktu probe HTTP health per layanan (port `HTTP_TIMEOUT_MS` lama).
const PROBE_TIMEOUT_MS: u64 = 1500;

/// Awal proses untuk `uptime_sec` health (padanan `process.uptime()` lama).
static MULAI_PROSES: OnceLock<Instant> = OnceLock::new();

fn sistem(e: laravel::Error) -> Galat {
    dari_galat_framework(e)
}

// ---------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------

/// Bentuk halaman tampil untuk respons (id string: id DB atau `default-<slug>` lama).
#[derive(Serialize)]
pub struct HalamanDto {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub content: String,
    pub updated_at: Option<String>,
}

fn baris_dari(page: &Page) -> domain::halaman::BarisHalaman {
    domain::halaman::BarisHalaman {
        id: page.id.to_string(),
        slug: page.slug.clone(),
        judul: page.title.clone(),
        konten: page.content.clone(),
    }
}

fn dto_dari(tampil: domain::halaman::HalamanTampil, diubah_pada: Option<Timestamp>) -> HalamanDto {
    HalamanDto {
        id: tampil.id,
        slug: tampil.slug,
        title: tampil.judul,
        content: tampil.konten,
        updated_at: diubah_pada.map(|t| t.to_string()),
    }
}

/// Ambil satu halaman: baris DB bila ada dan terisi, selain itu bawaan domain.
pub async fn ambil_halaman(slug: &str) -> HasilProses<HalamanDto> {
    if !domain::halaman::slug_resmi(slug) {
        return HasilProses::Gagal(Galat::baru(JenisGalat::TidakValid, "Slug halaman tidak dikenal"));
    }
    let page = match Page::first_where(Page::slug.eq(slug)).await {
        Ok(page) => page,
        Err(e) => return HasilProses::Gagal(sistem(e)),
    };
    let baris = page.as_ref().map(baris_dari);
    let tampil = domain::halaman::selesaikan(slug, baris.as_ref()).expect("slug resmi selalu punya bawaan");
    HasilProses::Sukses(dto_dari(tampil, page.map(|p| p.updated_at)))
}

/// Daftar admin lama: slug resmi berurutan digabung baris DB (kosong = bawaan).
pub async fn daftar_halaman_admin() -> HasilProses<Vec<HalamanDto>> {
    let rows = match Page::query().order_by(Page::slug).get().await {
        Ok(rows) => rows,
        Err(e) => return HasilProses::Gagal(sistem(e)),
    };
    let baris: Vec<domain::halaman::BarisHalaman> = rows.iter().map(baris_dari).collect();
    let hasil = domain::halaman::gabung_admin(&baris)
        .into_iter()
        .map(|tampil| {
            let diubah = rows.iter().find(|p| p.slug == tampil.slug).map(|p| p.updated_at);
            dto_dari(tampil, diubah)
        })
        .collect();
    HasilProses::Sukses(hasil)
}

/// Simpan (upsert per slug) halaman admin, lalu catat audit page.upsert secara
/// fire-and-forget: kegagalan audit tidak menggagalkan hasil simpan.
pub async fn simpan_halaman(
    slug: &str,
    judul: &str,
    konten: &str,
    aktor_id: Option<u64>,
    peran_aktor: &str,
) -> HasilProses<HalamanDto> {
    if let Err(galat) = domain::halaman::validasi_simpan(slug, judul, konten) {
        return HasilProses::Gagal(galat);
    }
    let konten = konten.to_owned();
    let page = match Page::first_where(Page::slug.eq(slug)).await {
        Ok(Some(mut page)) => {
            if let Err(e) = update!(page {
                title: judul.to_owned(),
                content: konten.clone(),
            })
            .await
            {
                return HasilProses::Gagal(sistem(e));
            }
            page
        }
        Ok(None) => {
            match create!(Page {
                slug: slug.to_owned(),
                title: judul.to_owned(),
                content: konten.clone(),
            })
            .await
            {
                Ok(page) => page,
                Err(e) => return HasilProses::Gagal(sistem(e)),
            }
        }
        Err(e) => return HasilProses::Gagal(sistem(e)),
    };

    let mut meta = serde_json::Map::new();
    meta.insert("slug".to_owned(), serde_json::Value::String(slug.to_owned()));
    meta.insert("title".to_owned(), serde_json::Value::String(judul.to_owned()));
    catat_audit(
        audit_masuk(aktor_id, peran_aktor, "page.upsert", "page", slug),
        serde_json::Value::Object(meta),
    )
    .await;

    let tampil = domain::halaman::selesaikan(slug, Some(&baris_dari(&page))).expect("slug resmi selalu punya bawaan");
    HasilProses::Sukses(dto_dari(tampil, Some(page.updated_at)))
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

/// Saring daftar audit (padanan opsi `list` lama).
pub struct SaringanAudit {
    pub page: Option<u64>,
    pub limit: Option<u64>,
    pub aksi: Option<String>,
    pub tipe_target: Option<String>,
}

/// Satu baris audit untuk respons.
#[derive(Serialize)]
pub struct AuditDto {
    pub id: u64,
    pub actor_id: Option<u64>,
    pub actor_role: String,
    pub action: String,
    pub target_type: Option<String>,
    pub target_id: Option<String>,
    pub meta: serde_json::Value,
    pub created_at: String,
}

/// Hasil daftar audit berpaginasi tetap (padanan bentuk lama `{items,total,page,limit}`).
#[derive(Serialize)]
pub struct DaftarAudit {
    pub items: Vec<AuditDto>,
    pub total: u64,
    pub page: u64,
    pub limit: u64,
}

fn dto_audit(log: &AuditLog) -> AuditDto {
    AuditDto {
        id: log.id,
        actor_id: log.actor_id,
        actor_role: log.actor_role.clone(),
        action: log.action.clone(),
        target_type: log.target_type.clone(),
        target_id: log.target_id.clone(),
        meta: log.meta.clone(),
        created_at: log.created_at.to_string(),
    }
}

/// Catat audit dengan semantik fire-and-forget lama (`audit.service.ts`):
/// semua kegagalan ditulis diam-diam dan tidak pernah menjadi galat pemanggil.
pub async fn catat_audit(masuk: domain::audit::AuditMasuk, meta: serde_json::Value) {
    if domain::audit::validasi(&masuk).is_err() {
        return;
    }
    let siap = domain::audit::siapkan(&masuk);
    let _ = create!(AuditLog {
        actor_id: siap.aktor_id,
        actor_role: siap.peran,
        action: siap.aksi,
        target_type: siap.tipe_target,
        target_id: siap.id_target,
        meta,
    })
    .await;
}

/// Daftar audit terbaru dulu dengan filter aksi/tipe target dan paginasi terklem.
pub async fn daftar_audit(saringan: SaringanAudit) -> HasilProses<DaftarAudit> {
    let (page, limit) = domain::audit::halaman_daftar(saringan.page, saringan.limit);
    let filter_aksi = saringan.aksi.as_deref().and_then(tak_kosong);
    let filter_tipe = saringan.tipe_target.as_deref().and_then(tak_kosong);
    let offset = (page - 1) * limit;

    let syarat = |query: laravel::db::Builder<AuditLog>| {
        let query = match &filter_aksi {
            Some(aksi) => query.filter(AuditLog::action.eq(aksi.clone())),
            None => query,
        };
        match &filter_tipe {
            Some(tipe) => query.filter(AuditLog::target_type.eq(tipe.clone())),
            None => query,
        }
    };

    let total = match syarat(AuditLog::query()).count().await {
        Ok(total) => total,
        Err(e) => return HasilProses::Gagal(sistem(e)),
    };
    let rows = match syarat(AuditLog::query())
        .order_by(AuditLog::created_at.desc())
        .order_by(AuditLog::id.desc())
        .limit(limit)
        .offset(offset)
        .get()
        .await
    {
        Ok(rows) => rows,
        Err(e) => return HasilProses::Gagal(sistem(e)),
    };

    HasilProses::Sukses(DaftarAudit {
        items: rows.iter().map(dto_audit).collect(),
        total,
        page,
        limit,
    })
}

fn tak_kosong(teks: &str) -> Option<String> {
    let terpangkas = teks.trim();
    if terpangkas.is_empty() {
        None
    } else {
        Some(terpangkas.to_owned())
    }
}

// ---------------------------------------------------------------------------
// Kontak
// ---------------------------------------------------------------------------

/// Hasil kirim kontak: id pesan yang tersimpan.
#[derive(Serialize)]
pub struct KontakHasil {
    pub id: u64,
}

/// Simpan pesan kontak dulu, lalu teruskan email best-effort: kegagalan email
/// tidak menggagalkan request (perilaku lama `contact.service.ts`).
pub async fn kirim_kontak(masuk: &domain::kontak::KontakMasuk) -> HasilProses<KontakHasil> {
    let siap = match domain::kontak::siapkan(masuk) {
        Ok(siap) => siap,
        Err(galat) => return HasilProses::Gagal(galat),
    };
    let pesan = match create!(ContactMessage {
        name: siap.nama.clone(),
        email: siap.email.clone(),
        organization: siap.organisasi.clone(),
        topic: siap.topik.clone(),
        message: siap.pesan.clone(),
    })
    .await
    {
        Ok(pesan) => pesan,
        Err(e) => return HasilProses::Gagal(sistem(e)),
    };
    coba_email_kontak(&siap).await;
    HasilProses::Sukses(KontakHasil { id: pesan.id })
}

/// Teruskan pesan ke inbox tim bila `CONTACT_EMAIL_TO` terisi; semua kegagalan ditelan.
async fn coba_email_kontak(siap: &domain::kontak::KontakSiap) {
    let tujuan = laravel::config()
        .section::<Probe>()
        .contact_email_to
        .clone()
        .unwrap_or_default();
    if tujuan.trim().is_empty() {
        return;
    }
    let organisasi = if siap.organisasi.is_empty() {
        "-"
    } else {
        &siap.organisasi
    };
    let baris = |label: &str, nilai: &str| {
        format!(
            "<tr><td style=\"padding:4px 12px 4px 0;color:#64748b;font-size:13px;\">{label}</td>\
             <td style=\"padding:4px 0;color:#0f172a;font-size:13px;font-weight:600;\">{}</td></tr>",
            domain::kontak::escape_html(nilai)
        )
    };
    let tabel = format!(
        "{}{}{}{}",
        baris("Nama", &siap.nama),
        baris("Email", &siap.email),
        baris("Organisasi", organisasi),
        baris("Kebutuhan", &siap.topik),
    );
    let html = format!(
        "<div style=\"font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:24px;color:#1e293b;\">\
         <div style=\"max-width:520px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;\">\
         <div style=\"background:#0f172a;padding:16px 24px;color:#fff;font-weight:700;\">Pesan baru dari form kontak</div>\
         <div style=\"padding:24px;\"><table style=\"border-collapse:collapse;\">{tabel}</table>\
         <p style=\"margin:16px 0 0;font-size:14px;line-height:1.7;color:#334155;white-space:pre-line;\">{}</p>\
         </div></div></div>",
        domain::kontak::escape_html(&siap.pesan)
    );
    let subjek = format!("[Kontak] {} \u{2014} {}", siap.topik, siap.nama);
    let _ = mail::to(tujuan.trim())
        .send(Message::new().subject(subjek).html(html))
        .await;
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

/// Satu hasil cek layanan untuk respons health.
#[derive(Serialize)]
pub struct CekDto {
    pub nama: &'static str,
    pub ok: bool,
    pub status: &'static str,
    pub ms: u64,
    pub detail: String,
}

/// Laporan health agregat (padanan `HealthReport` lama, cek `mongo` menjadi `mariadb`).
#[derive(Serialize)]
pub struct LaporanHealth {
    pub status: String,
    pub version: &'static str,
    pub uptime_sec: u64,
    pub checks: Vec<CekDto>,
}

fn cek_dto(cek: &domain::health::CekLayanan) -> CekDto {
    CekDto {
        nama: cek.nama,
        ok: cek.status.ok(),
        status: cek.status.sebagai_str(),
        ms: cek.ms,
        detail: cek.detail.clone(),
    }
}

fn potong(teks: &str) -> String {
    teks.chars().take(200).collect()
}

/// Probe satu layanan HTTP dengan timeout 1500ms; basis kosong = tidak dikonfigurasi.
async fn probe_http(nama: &'static str, basis: &str) -> domain::health::CekLayanan {
    use domain::health::StatusLayanan;

    let Some(url) = domain::health::url_probe(nama, basis) else {
        return domain::health::CekLayanan::tidak_dikonfigurasi(nama);
    };
    let mulai = Instant::now();
    let (status, detail) = match client::get(&url)
        .timeout(std::time::Duration::from_millis(PROBE_TIMEOUT_MS))
        .await
    {
        Ok(respons) => {
            let kode = respons.status().as_u16();
            let status = if respons.successful() {
                StatusLayanan::Sehat
            } else {
                StatusLayanan::Gagal
            };
            (status, format!("HTTP {kode}"))
        }
        Err(e) => (StatusLayanan::Gagal, potong(&e.to_string())),
    };
    domain::health::CekLayanan {
        nama,
        status,
        ms: mulai.elapsed().as_millis() as u64,
        detail,
    }
}

/// Cek DB utama lewat ping SQL `SELECT 1` pada koneksi model bawaan.
async fn cek_db_utama() -> domain::health::CekLayanan {
    use domain::health::StatusLayanan;

    let mulai = Instant::now();
    let (status, detail) = match db::query!("SELECT 1").scalar::<i64>().await {
        Ok(Some(_)) => (StatusLayanan::Sehat, "ok".to_owned()),
        Ok(None) => (StatusLayanan::Gagal, "tidak ada respons".to_owned()),
        Err(e) => (StatusLayanan::Gagal, potong(&e.to_string())),
    };
    domain::health::CekLayanan {
        nama: domain::health::DB_UTAMA,
        status,
        ms: mulai.elapsed().as_millis() as u64,
        detail,
    }
}

/// Health agregat: MariaDB (ping) + probe HTTP Elasticsearch/MinIO/Mailpit bila env terisi.
/// Status `ok` hanya bila DB utama sehat (perilaku lama); yang tidak dikonfigurasi
/// atau gagal dilaporkan per cek tanpa mengubah aturan status itu.
pub async fn cek_health() -> LaporanHealth {
    let mulai = *MULAI_PROSES.get_or_init(Instant::now);

    let cek_db = cek_db_utama().await;
    let status = domain::health::status_laporan(&cek_db).to_owned();

    let config = laravel::config();
    let node_es = config.section::<Pencarian>().node.clone().unwrap_or_default();
    let endpoint_s3 = config.section::<Penyimpanan>().endpoint.clone().unwrap_or_default();
    let mailpit = config.section::<Probe>().mailpit_url.clone().unwrap_or_default();

    let mut cek = vec![cek_db];
    cek.push(probe_http(domain::health::ELASTICSEARCH, &node_es).await);
    cek.push(probe_http(domain::health::MINIO, &endpoint_s3).await);
    cek.push(probe_http(domain::health::MAILPIT, &mailpit).await);

    LaporanHealth {
        status,
        version: env!("CARGO_PKG_VERSION"),
        uptime_sec: mulai.elapsed().as_secs(),
        checks: cek.iter().map(cek_dto).collect(),
    }
}

// ---------------------------------------------------------------------------
// Pembantu audit untuk pemanggil
// ---------------------------------------------------------------------------

/// Bangun masukan audit dari aktor + aksi/target (dipakai handler simpan halaman).
pub fn audit_masuk(
    aktor_id: Option<u64>,
    peran: &str,
    aksi: &str,
    tipe_target: &str,
    id_target: &str,
) -> domain::audit::AuditMasuk {
    domain::audit::AuditMasuk {
        aktor_id: aktor_id.map_or_else(String::new, |id| id.to_string()),
        peran: peran.to_owned(),
        aksi: aksi.to_owned(),
        tipe_target: tipe_target.to_owned(),
        id_target: id_target.to_owned(),
    }
}
