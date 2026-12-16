//! Kasus pakai modul pembayaran. Handler menerjemahkan HTTP menjadi
//! panggilan ke sini; aturan murni ada di `domain`, pemetaan database di
//! `models`. Akses modul lain hanya lewat API publik: katalog (validasi
//! kupon, tandai terpakai, model Course), belajar (cek terdaftar, enroll
//! purchased), identitas (model User), pengaturan (catat_audit).

use std::collections::{HashMap, HashSet};
use std::time::Duration;

use laravel::db::Json;
use laravel::http::client;
use laravel::mail::{self, Attachment, Message};
use laravel::model::{create, update};
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::{Value, json};

use super::domain::{
    DataInvoicePdf, FaktaNotifikasi, JenisProdukAi, LEASE_EMAIL_MENIT, LEASE_PEMENUHAN_MENIT, StatusBayar,
    StatusPayout, ULANG_EMAIL_DETIK, baris_csv, boleh_diproses, boleh_klaim_email, boleh_klaim_pemenuhan,
    boleh_transisi, buat_order_id, durasi_hari_ai, format_rupiah, hitung_fee, kandidat_rekonsiliasi, kedaluwarsa_paksa,
    nominal_cocok, nomor_invoice, periksa_checkout_ai, periksa_checkout_kursus, periksa_format_kupon,
    periksa_pembuatan_payout, periksa_penolakan_payout, petakan_status, render_pdf, status_valid,
    verifikasi_tanda_tangan, waktu_epoch,
};
use super::models::{AiOrder, EarningsLedger, Invoice, Payment, Payout};
use crate::config::ai::Ai as KonfigurasiAi;
use crate::config::pembayaran::Pembayaran;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::pemenuh_order_ai::{PemenuhOrderAi, PemenuhanAi};
use crate::modules::belajar::actions as belajar_actions;
use crate::modules::belajar::actions::Pelaku as PelakuBelajar;
use crate::modules::belajar::domain::SumberEnrollment;
use crate::modules::identitas::models::{Role, User};
use crate::modules::katalog::actions as katalog_actions;
use crate::modules::katalog::models::Course;
use crate::modules::pengaturan::actions as pengaturan_actions;
use crate::modules::pengaturan::domain::audit::AuditMasuk;

type Hasil<T> = Result<T, Galat>;

fn sistem(galat: laravel::Error) -> Galat {
    Galat::baru(JenisGalat::Sistem, galat.to_string())
}

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

fn tidak_berizin(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakBerizin, pesan)
}

fn tidak_ada(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakAda, pesan)
}

fn sekarang() -> Timestamp {
    laravel::now().into()
}

fn detik_sejak(mulai: Timestamp) -> i64 {
    (laravel::now().timestamp() - mulai).as_secs() as i64
}

fn epoch_ms() -> i64 {
    laravel::now().timestamp().as_millisecond() as i64
}

fn lease_baru() -> String {
    laravel::str::random(32)
}

fn menit_lagi(menit: i64) -> Timestamp {
    laravel::now().timestamp() + jiff::Span::new().minutes(menit)
}

fn detik_lagi(detik: i64) -> Timestamp {
    laravel::now().timestamp() + jiff::Span::new().seconds(detik)
}

fn escape_html(teks: &str) -> String {
    teks.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

/// Pelaku operasi pembayaran. `admin`/`mentor` dipasok handler dari peran
/// pengguna modul identitas; handler adalah satu-satunya penerjemah peran.
#[derive(Clone, Copy, Debug)]
pub struct Pelaku {
    pub user_id: u64,
    pub admin: bool,
    pub mentor: bool,
}

// ---------------------------------------------------------------------------
// Konfigurasi gateway (section config framework: crate::config::pembayaran
// + ai, ditambah section app framework untuk APP_ENV/APP_URL)
// ---------------------------------------------------------------------------

struct Konfigurasi {
    server_key: String,
    sandbox: bool,
    mock_enabled: bool,
    produksi: bool,
    fee_persen: f64,
    expiry_jam: i64,
    app_url: String,
    ai_app_url: String,
}

/// Teks section opsional yang sudah di-trim; kosong/hilang menjadi None.
fn teks_opsional(nilai: Option<&str>) -> Option<String> {
    nilai.map(str::trim).filter(|teks| !teks.is_empty()).map(str::to_owned)
}

fn konfigurasi() -> Konfigurasi {
    let config = laravel::config();
    let pembayaran: &Pembayaran = config.section();
    let ai: &KonfigurasiAi = config.section();
    let produksi = config.app.env.is_production();
    let app_url = teks_opsional(pembayaran.app_url.as_deref())
        .unwrap_or_else(|| config.app.url.clone())
        .trim_end_matches('/')
        .to_owned();
    let ai_app_url = teks_opsional(ai.app_url.as_deref())
        .unwrap_or_else(|| "http://localhost:5174".to_owned())
        .trim_end_matches('/')
        .to_owned();
    Konfigurasi {
        server_key: pembayaran.server_key.trim().to_owned(),
        sandbox: pembayaran.sandbox,
        mock_enabled: !produksi && pembayaran.mock,
        produksi,
        fee_persen: pembayaran.fee_persen.unwrap_or(10.0),
        expiry_jam: pembayaran.expiry_jam.filter(|j| *j > 0).unwrap_or(24),
        app_url,
        ai_app_url,
    }
}

fn gateway_terkonfigurasi(cfg: &Konfigurasi) -> bool {
    !cfg.server_key.is_empty() && !cfg.mock_enabled
}

fn sandi_url(teks: &str) -> String {
    let mut hasil = String::with_capacity(teks.len());
    for byte in teks.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                hasil.push(char::from(byte));
            }
            _ => hasil.push_str(&format!("%{byte:02X}")),
        }
    }
    hasil
}

fn galat_gateway() -> Galat {
    Galat::baru(
        JenisGalat::Sistem,
        "Gateway pembayaran belum dapat dihubungi. Coba lagi.",
    )
}

/// Buat transaksi Snap; mengembalikan (token, redirect_url).
async fn snap_buat(cfg: &Konfigurasi, params: Value) -> Hasil<(String, String)> {
    let basis = if cfg.sandbox {
        "https://app.sandbox.midtrans.com"
    } else {
        "https://app.midtrans.com"
    };
    let respons = client::post(format!("{basis}/snap/v1/transactions"))
        .basic_auth(&cfg.server_key, "")
        .timeout(Duration::from_secs(5))
        .json(params)
        .await
        .map_err(|_| galat_gateway())?;
    if !respons.successful() {
        return Err(galat_gateway());
    }
    let nilai: Value = respons.json().map_err(|_| galat_gateway())?;
    Ok((
        nilai["token"].as_str().unwrap_or("").to_owned(),
        nilai["redirect_url"].as_str().unwrap_or("").to_owned(),
    ))
}

/// Ambil status transaksi dari gateway; None bila tidak dapat/hilang.
async fn snap_status(cfg: &Konfigurasi, order_id: &str) -> Option<Value> {
    let basis = if cfg.sandbox {
        "https://api.sandbox.midtrans.com"
    } else {
        "https://api.midtrans.com"
    };
    let respons = client::get(format!("{basis}/v2/{}/status", sandi_url(order_id)))
        .basic_auth(&cfg.server_key, "")
        .timeout(Duration::from_secs(5))
        .await
        .ok()?;
    if !respons.successful() {
        return None;
    }
    respons.json().ok()
}

// ---------------------------------------------------------------------------
// Pengayaan DTO pembayaran (nomor invoice, judul, pembeli — batched)
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct PaymentDenganInfo {
    pub payment: Payment,
    pub invoice_number: Option<String>,
    pub course_title: Option<String>,
    pub buyer_name: Option<String>,
    pub buyer_email: Option<String>,
}

async fn info_payment(rows: Vec<Payment>) -> Hasil<Vec<PaymentDenganInfo>> {
    if rows.is_empty() {
        return Ok(Vec::new());
    }
    let order_ids: Vec<String> = rows.iter().map(|r| r.order_id.clone()).collect();
    let nomor = Invoice::query()
        .filter(Invoice::order_id.is_in(order_ids))
        .get()
        .await
        .map_err(sistem)?
        .into_iter()
        .map(|inv| (inv.order_id, inv.number))
        .collect::<HashMap<_, _>>();

    let course_ids: Vec<u64> = rows
        .iter()
        .map(|r| r.course_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let judul = Course::query()
        .filter(Course::id.is_in(course_ids))
        .get()
        .await
        .map_err(sistem)?
        .into_iter()
        .map(|c| (c.id, c.title))
        .collect::<HashMap<_, _>>();

    let user_ids: Vec<u64> = rows
        .iter()
        .map(|r| r.user_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let pembeli = User::query()
        .filter(User::id.is_in(user_ids))
        .get()
        .await
        .map_err(sistem)?
        .into_iter()
        .map(|u| (u.id, (u.name, u.email)))
        .collect::<HashMap<_, _>>();

    Ok(rows
        .into_iter()
        .map(|payment| {
            let (buyer_name, buyer_email) = pembeli
                .get(&payment.user_id)
                .cloned()
                .map(|(n, e)| (Some(n), Some(e)))
                .unwrap_or((None, None));
            PaymentDenganInfo {
                invoice_number: nomor.get(&payment.order_id).cloned(),
                course_title: judul.get(&payment.course_id).cloned(),
                buyer_name,
                buyer_email,
                payment,
            }
        })
        .collect())
}

async fn info_satu(payment: Payment) -> Hasil<PaymentDenganInfo> {
    let mut daftar = info_payment(vec![payment]).await?;
    Ok(daftar.pop().expect("satu baris selalu ada"))
}

async fn ambil_payment(id: u64) -> Hasil<Payment> {
    Payment::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Transaksi tidak ditemukan"))
}

async fn ambil_payment_berdasarkan_order(order_id: &str) -> Hasil<Option<Payment>> {
    Payment::query()
        .filter(Payment::order_id.eq(order_id.to_owned()))
        .first()
        .await
        .map_err(sistem)
}

fn enum_status(teks: &str) -> StatusBayar {
    StatusBayar::dari_str(teks).unwrap_or(StatusBayar::Pending)
}

// ---------------------------------------------------------------------------
// Checkout kursus
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Serialize)]
pub struct HasilCheckout {
    pub settled: bool,
    pub order_id: String,
    pub token: Option<String>,
    pub redirect_url: Option<String>,
    pub mock: bool,
    pub gross_amount: i64,
    pub discount_amount: i64,
}

/// Buat pembayaran kursus: validasi kursus/kupon/enrollment, Snap bila
/// gateway terkonfigurasi, settlement langsung bila harga akhir nol.
pub async fn buat_checkout(user_id: u64, course_id: u64, coupon_code: Option<&str>) -> Hasil<HasilCheckout> {
    let course = Course::find(course_id)
        .await
        .map_err(sistem)?
        .filter(|c| c.status == "published")
        .ok_or_else(|| tidak_ada("Course tidak ditemukan"))?;
    let kode_kupon = coupon_code.map(str::trim).filter(|k| !k.is_empty());
    // Format kupon adalah validasi masukan: sebelum gerbang bisnis (paritas zod lama).
    let kode_bersih = kode_kupon.map(periksa_format_kupon).transpose()?;
    let sudah = belajar_actions::apakah_terdaftar(user_id, course_id).await?;
    periksa_checkout_kursus(true, course.price, sudah)?;

    let (potongan, harga_akhir, kode_tersimpan) = match kode_bersih {
        Some(kode_bersih) => {
            let hasil = katalog_actions::validasi_kupon_untuk_beli(&kode_bersih, course.price, Some(course_id)).await?;
            (hasil.potongan, hasil.harga_akhir, Some(kode_bersih))
        }
        None => (0, course.price, None),
    };

    let cfg = konfigurasi();
    let order_id = buat_order_id(course_id, user_id, epoch_ms());
    let mut snap_token = String::new();
    let mut redirect_url = String::new();
    if gateway_terkonfigurasi(&cfg) && harga_akhir > 0 {
        let pembeli = User::find(user_id).await.map_err(sistem)?;
        let url_selesai = format!("{}/payment/finish", cfg.app_url);
        let params = json!({
            "transaction_details": { "order_id": order_id, "gross_amount": harga_akhir },
            "customer_details": {
                "first_name": pembeli.as_ref().map(|u| u.name.clone()).unwrap_or_else(|| "Siswa".to_owned()),
                "email": pembeli.as_ref().map(|u| u.email.clone()).unwrap_or_default(),
            },
            "callbacks": { "finish": url_selesai, "error": url_selesai, "unfinish": url_selesai },
            "expiry": { "unit": "hours", "duration": cfg.expiry_jam },
        });
        let (token, redirect) = snap_buat(&cfg, params).await?;
        snap_token = token;
        redirect_url = redirect;
    }

    let lunas_langsung = harga_akhir == 0;
    let created = create!(Payment {
        user_id,
        course_id,
        mentor_id: course.mentor_id,
        order_id: order_id.clone(),
        gross_amount: harga_akhir,
        coupon_code: kode_tersimpan,
        discount_amount: potongan,
        status: if lunas_langsung {
            StatusBayar::Settlement.as_str()
        } else {
            StatusBayar::Pending.as_str()
        },
        snap_token: snap_token.clone(),
        redirect_url: redirect_url.clone(),
        payment_type: if lunas_langsung { "coupon" } else { "" },
        settled_at: if lunas_langsung { Some(sekarang()) } else { None },
        fulfillment_pending: lunas_langsung,
    })
    .await
    .map_err(sistem)?;
    if lunas_langsung {
        selesaikan_pemenuhan_payment(&created).await?;
    }
    Ok(HasilCheckout {
        settled: lunas_langsung,
        order_id,
        token: if snap_token.is_empty() { None } else { Some(snap_token) },
        redirect_url: if redirect_url.is_empty() {
            None
        } else {
            Some(redirect_url)
        },
        mock: !gateway_terkonfigurasi(&cfg),
        gross_amount: harga_akhir,
        discount_amount: potongan,
    })
}

/// Daftar pembayaran milik pengguna (filter status opsional, urut terbaru).
pub async fn daftar_pembayaran_saya(
    user_id: u64,
    status: Option<&str>,
    page: Option<u64>,
    limit: Option<u64>,
) -> Hasil<(Vec<PaymentDenganInfo>, u64)> {
    let status = status.map(status_valid).transpose()?;
    let (page, limit) = halaman(page, limit);
    let offset = (page - 1) * limit;
    let syarat = |query: laravel::db::Builder<Payment>| {
        let query = query.filter(Payment::user_id.eq(user_id));
        match status {
            Some(s) => query.filter(Payment::status.eq(s.as_str())),
            None => query,
        }
    };
    let total = syarat(Payment::query()).count().await.map_err(sistem)?;
    let rows = syarat(Payment::query())
        .order_by(Payment::created_at.desc())
        .order_by(Payment::id.desc())
        .limit(limit)
        .offset(offset)
        .get()
        .await
        .map_err(sistem)?;
    Ok((info_payment(rows).await?, total))
}

/// Daftar pembayaran admin (filter status + cari order_id).
pub async fn daftar_pembayaran_admin(
    pelaku: &Pelaku,
    status: Option<&str>,
    q: Option<&str>,
    page: Option<u64>,
    limit: Option<u64>,
) -> Hasil<(Vec<PaymentDenganInfo>, u64)> {
    pastikan_admin(pelaku)?;
    let status = status.map(status_valid).transpose()?;
    let kata = q.map(str::trim).filter(|k| !k.is_empty()).map(str::to_owned);
    let (page, limit) = halaman(page, limit);
    let offset = (page - 1) * limit;
    let syarat = |query: laravel::db::Builder<Payment>| {
        let query = match status {
            Some(s) => query.filter(Payment::status.eq(s.as_str())),
            None => query,
        };
        match &kata {
            Some(k) => query.filter(Payment::order_id.contains(k.clone())),
            None => query,
        }
    };
    let total = syarat(Payment::query()).count().await.map_err(sistem)?;
    let rows = syarat(Payment::query())
        .order_by(Payment::created_at.desc())
        .order_by(Payment::id.desc())
        .limit(limit)
        .offset(offset)
        .get()
        .await
        .map_err(sistem)?;
    Ok((info_payment(rows).await?, total))
}

fn halaman(page: Option<u64>, limit: Option<u64>) -> (u64, u64) {
    (page.unwrap_or(1).max(1), limit.unwrap_or(20).clamp(1, 100))
}

fn pastikan_admin(pelaku: &Pelaku) -> Hasil<()> {
    if pelaku.admin {
        Ok(())
    } else {
        Err(tidak_berizin("Khusus admin"))
    }
}

/// Ringkasan pendapatan mentor untuk halaman Inertia: 50 baris ledger
/// terbaru + total bruto/net seluruh catatan mentor.
pub struct PendapatanMentor {
    pub items: Vec<EarningsLedger>,
    pub total_gross: i64,
    pub total_net: i64,
}

pub async fn daftar_pendapatan_mentor(mentor_id: u64) -> Hasil<PendapatanMentor> {
    let items = EarningsLedger::query()
        .filter(EarningsLedger::mentor_id.eq(mentor_id))
        .order_by(EarningsLedger::settled_at.desc())
        .order_by(EarningsLedger::id.desc())
        .limit(50)
        .get()
        .await
        .map_err(sistem)?;
    let total_gross = EarningsLedger::query()
        .filter(EarningsLedger::mentor_id.eq(mentor_id))
        .sum(EarningsLedger::gross)
        .await
        .map_err(sistem)?
        .unwrap_or(0);
    let total_net = EarningsLedger::query()
        .filter(EarningsLedger::mentor_id.eq(mentor_id))
        .sum(EarningsLedger::net)
        .await
        .map_err(sistem)?
        .unwrap_or(0);
    Ok(PendapatanMentor {
        items,
        total_gross,
        total_net,
    })
}

/// CSV pendapatan mentor (dos: header + baris ledger terurut settlement desc).
pub async fn ekspor_pendapatan_csv(mentor_id: u64) -> Hasil<String> {
    let rows = EarningsLedger::query()
        .filter(EarningsLedger::mentor_id.eq(mentor_id))
        .order_by(EarningsLedger::settled_at.desc())
        .order_by(EarningsLedger::id.desc())
        .limit(5000)
        .get()
        .await
        .map_err(sistem)?;
    let txn_ids: Vec<u64> = rows.iter().map(|r| r.transaction_id).collect();
    let order_of = if txn_ids.is_empty() {
        HashMap::new()
    } else {
        Payment::query()
            .filter(Payment::id.is_in(txn_ids))
            .get()
            .await
            .map_err(sistem)?
            .into_iter()
            .map(|p| (p.id, p.order_id))
            .collect::<HashMap<_, _>>()
    };
    let mut hasil = "order_id,settled_at,gross,fee,net\r\n".to_owned();
    for row in rows {
        let sel = [
            order_of.get(&row.transaction_id).cloned().unwrap_or_default(),
            row.settled_at.map(|t| t.to_string()).unwrap_or_default(),
            row.gross.to_string(),
            hitung_fee(row.gross, row.platform_fee_percent).to_string(),
            row.net.to_string(),
        ];
        hasil.push_str(&baris_csv(&sel));
        hasil.push_str("\r\n");
    }
    Ok(hasil)
}

// ---------------------------------------------------------------------------
// Fulfillment settlement kursus: lease -> enroll + ledger/kupon -> invoice
// ---------------------------------------------------------------------------

async fn terapkan_pemenuhan_payment(payment: &Payment) -> Hasil<()> {
    if !belajar_actions::apakah_terdaftar(payment.user_id, payment.course_id).await? {
        let pelaku = PelakuBelajar {
            user_id: payment.user_id,
            admin: false,
            mentor: false,
        };
        match belajar_actions::enroll(&pelaku, payment.course_id, SumberEnrollment::Purchased).await {
            Ok(_) => {}
            Err(galat) if galat.jenis == JenisGalat::Konflik => {}
            Err(galat) => return Err(galat),
        }
    }
    let sudah_ada = EarningsLedger::query()
        .filter(EarningsLedger::transaction_id.eq(payment.id))
        .exists()
        .await
        .map_err(sistem)?;
    if !sudah_ada {
        let cfg = konfigurasi();
        let fee = hitung_fee(payment.gross_amount, cfg.fee_persen);
        create!(EarningsLedger {
            transaction_id: payment.id,
            mentor_id: payment.mentor_id,
            gross: payment.gross_amount,
            platform_fee_percent: cfg.fee_persen,
            net: payment.gross_amount - fee,
            settled_at: Some(sekarang()),
        })
        .await
        .map_err(sistem)?;
        if let Some(kode) = &payment.coupon_code
            && !kode.is_empty()
        {
            katalog_actions::tandai_kupon_terpakai(kode).await?;
        }
    }
    Ok(())
}

/// Selesaikan fulfillment satu pembayaran settlement (idempoten via lease),
/// lalu pastikan invoice terbit.
async fn selesaikan_pemenuhan_payment(payment: &Payment) -> Hasil<()> {
    if payment.fulfillment_pending {
        let fresh = ambil_payment(payment.id).await?;
        if fresh.fulfillment_pending {
            if !boleh_klaim_pemenuhan(StatusBayar::Settlement, true, fresh.fulfillment_lease_until, sekarang()) {
                return Err(Galat::baru(
                    JenisGalat::KunciSibuk,
                    "Pembayaran sedang diproses; ulangi notifikasi",
                ));
            }
            let lease = lease_baru();
            let sampai = menit_lagi(LEASE_PEMENUHAN_MENIT);
            let lease_isi = Some(lease.clone());
            let sampai_isi = Some(sampai);
            let mut acuan = fresh.clone();
            update!(acuan {
                fulfillment_lease: lease_isi,
                fulfillment_lease_until: sampai_isi,
            })
            .await
            .map_err(sistem)?;
            match terapkan_pemenuhan_payment(&fresh).await {
                Ok(()) => {
                    let mut selesai = fresh.clone();
                    update!(selesai {
                        fulfillment_pending: false,
                        fulfillment_lease: None::<String>,
                        fulfillment_lease_until: None::<Timestamp>,
                    })
                    .await
                    .map_err(sistem)?;
                }
                Err(galat) => {
                    let mut bersih = fresh.clone();
                    let _ = update!(bersih {
                        fulfillment_lease: None::<String>,
                        fulfillment_lease_until: None::<Timestamp>,
                    })
                    .await;
                    return Err(galat);
                }
            }
        }
    }
    let course = Course::find(payment.course_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| Galat::baru(JenisGalat::Sistem, "Data invoice belum tersedia"))?;
    let pembeli = User::find(payment.user_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| Galat::baru(JenisGalat::Sistem, "Data invoice belum tersedia"))?;
    let settled_at = payment
        .settled_at
        .ok_or_else(|| Galat::baru(JenisGalat::Sistem, "Data invoice belum tersedia"))?;
    terbitkan_invoice(InvoiceMasuk {
        order_id: payment.order_id.clone(),
        user_id: payment.user_id,
        buyer_name: pembeli.name,
        buyer_email: pembeli.email,
        item_title: course.title,
        amount: payment.gross_amount,
        discount_amount: payment.discount_amount,
        payment_type: if payment.payment_type.is_empty() {
            "Midtrans".to_owned()
        } else {
            payment.payment_type.clone()
        },
        paid_at: settled_at,
        mock: payment.payment_type == "mock",
    })
    .await?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Webhook + transisi status (kursus dan AI berbagi bentuk)
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct NotifikasiMasuk {
    pub order_id: String,
    pub status_code: String,
    pub gross_amount: String,
    pub signature_key: String,
    pub transaction_status: String,
    pub fraud_status: Option<String>,
    pub payment_type: Option<String>,
}

impl NotifikasiMasuk {
    fn fakta(&self) -> FaktaNotifikasi<'_> {
        FaktaNotifikasi {
            transaction_status: &self.transaction_status,
            status_code: &self.status_code,
            fraud_status: self.fraud_status.as_deref(),
        }
    }

    fn payload_json(&self) -> Value {
        json!({
            "order_id": self.order_id,
            "status_code": self.status_code,
            "gross_amount": self.gross_amount,
            "signature_key": self.signature_key,
            "transaction_status": self.transaction_status,
            "fraud_status": self.fraud_status,
            "payment_type": self.payment_type,
        })
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct HasilWebhook {
    pub handled: bool,
    pub reason: Option<String>,
}

/// Webhook gateway publik: verifikasi tanda tangan, dispatch `ai-` ke
/// jalur order AI, selain itu ke pembayaran kursus.
pub async fn tangani_webhook(body: &NotifikasiMasuk) -> Hasil<HasilWebhook> {
    if body.order_id.starts_with("ai-") {
        return tangani_webhook_ai(body).await;
    }
    let cfg = konfigurasi();
    if !verifikasi_tanda_tangan(
        &body.order_id,
        &body.status_code,
        &body.gross_amount,
        &body.signature_key,
        &cfg.server_key,
    ) {
        return Err(tidak_berizin("Signature webhook tidak valid"));
    }
    let Some(payment) = ambil_payment_berdasarkan_order(&body.order_id).await? else {
        return Ok(HasilWebhook {
            handled: false,
            reason: Some("order tidak dikenal".to_owned()),
        });
    };
    if !nominal_cocok(&body.gross_amount, payment.gross_amount) {
        return Err(tidak_valid("Nominal pembayaran tidak sesuai pesanan"));
    }
    terapkan_notifikasi_payment(
        &payment,
        &body.fakta(),
        body.payment_type.as_deref(),
        body.payload_json(),
    )
    .await
}

async fn terapkan_notifikasi_payment(
    payment: &Payment,
    fakta: &FaktaNotifikasi<'_>,
    payment_type: Option<&str>,
    payload: Value,
) -> Hasil<HasilWebhook> {
    let Some(mapped) = petakan_status(fakta) else {
        return Ok(HasilWebhook {
            handled: false,
            reason: Some(format!("status {} diabaikan", fakta.transaction_status)),
        });
    };
    let saat_ini = enum_status(&payment.status);
    if saat_ini == StatusBayar::Settlement && mapped == StatusBayar::Settlement {
        selesaikan_pemenuhan_payment(payment).await?;
        return Ok(HasilWebhook {
            handled: true,
            reason: None,
        });
    }
    if boleh_transisi(saat_ini, mapped) {
        let mut ubahan = payment.clone();
        // Nilai baru dihitung tanpa memutasi struct: builder update!
        // membandingkan setter dengan nilai struct saat ini, jadi
        // mutasi-dulu-lalu-setter-nilai-sama menjadi no-op di DB.
        let status_baru = mapped.as_str().to_owned();
        let tipe_baru = payment_type
            .map(str::to_owned)
            .unwrap_or_else(|| ubahan.payment_type.clone());
        let payload_baru = Some(Json(payload));
        let settled_baru = if mapped == StatusBayar::Settlement {
            Some(ubahan.settled_at.unwrap_or_else(sekarang))
        } else {
            ubahan.settled_at
        };
        let pending_baru = mapped == StatusBayar::Settlement || ubahan.fulfillment_pending;
        update!(ubahan {
            status: status_baru.clone(),
            payment_type: tipe_baru.clone(),
            webhook_payload: payload_baru.clone(),
            settled_at: settled_baru,
            fulfillment_pending: pending_baru,
        })
        .await
        .map_err(sistem)?;
        ubahan.status = status_baru;
        ubahan.payment_type = tipe_baru;
        ubahan.webhook_payload = payload_baru;
        ubahan.settled_at = settled_baru;
        ubahan.fulfillment_pending = pending_baru;
        if mapped == StatusBayar::Settlement {
            selesaikan_pemenuhan_payment(&ubahan).await?;
        }
    }
    Ok(HasilWebhook {
        handled: true,
        reason: None,
    })
}

// ---------------------------------------------------------------------------
// Dev-settle + sinkronisasi/rekonsiliasi
// ---------------------------------------------------------------------------

/// Dev-settle kursus (mode mock saja): settlement + fulfillment.
pub async fn selesaikan_manual(order_id: &str, user_id: u64) -> Hasil<PaymentDenganInfo> {
    let cfg = konfigurasi();
    if gateway_terkonfigurasi(&cfg) || cfg.produksi {
        return Err(tidak_valid("Endpoint pengembangan hanya untuk mode mock"));
    }
    let payment = ambil_payment_berdasarkan_order(order_id)
        .await?
        .filter(|p| p.user_id == user_id)
        .ok_or_else(|| tidak_ada("Transaksi tidak ditemukan"))?;
    if enum_status(&payment.status) == StatusBayar::Settlement {
        selesaikan_pemenuhan_payment(&payment).await?;
        return info_satu(ambil_payment(payment.id).await?).await;
    }
    if enum_status(&payment.status) != StatusBayar::Pending {
        return info_satu(payment).await;
    }
    let mut ubahan = payment.clone();
    let settled_baru = Some(sekarang());
    update!(ubahan {
        status: StatusBayar::Settlement.as_str(),
        settled_at: settled_baru,
        payment_type: "mock",
        fulfillment_pending: true,
    })
    .await
    .map_err(sistem)?;
    ubahan.status = StatusBayar::Settlement.as_str().to_owned();
    ubahan.settled_at = settled_baru;
    ubahan.payment_type = "mock".to_owned();
    ubahan.fulfillment_pending = true;
    selesaikan_pemenuhan_payment(&ubahan).await?;
    info_satu(ambil_payment(payment.id).await?).await
}

async fn segarkan_payment(payment: &Payment) -> Hasil<()> {
    let status = enum_status(&payment.status);
    if status == StatusBayar::Settlement {
        if payment.fulfillment_pending {
            selesaikan_pemenuhan_payment(payment).await?;
        }
        return Ok(());
    }
    if status != StatusBayar::Pending {
        return Ok(());
    }
    let cfg = konfigurasi();
    if gateway_terkonfigurasi(&cfg) {
        sinkron_gateway(payment, &cfg).await
    } else {
        kedaluwarsa_pakai(payment, &cfg).await
    }
}

async fn kedaluwarsa_pakai(payment: &Payment, cfg: &Konfigurasi) -> Hasil<()> {
    if !kedaluwarsa_paksa(detik_sejak(payment.created_at), cfg.expiry_jam) {
        return Ok(());
    }
    let fresh = ambil_payment(payment.id).await?;
    if enum_status(&fresh.status) != StatusBayar::Pending {
        return Ok(());
    }
    let mut ubahan = fresh.clone();
    update!(ubahan {
        status: StatusBayar::Expire.as_str(),
    })
    .await
    .map_err(sistem)?;
    Ok(())
}

async fn sinkron_gateway(payment: &Payment, cfg: &Konfigurasi) -> Hasil<()> {
    let Some(remote) = snap_status(cfg, &payment.order_id).await else {
        return Ok(());
    };
    let mut tersinkron = payment.clone();
    let synced = Some(sekarang());
    update!(tersinkron { last_synced_at: synced }).await.map_err(sistem)?;

    let gross_remote = remote["gross_amount"].as_str().unwrap_or("");
    if !nominal_cocok(gross_remote, payment.gross_amount) {
        return Ok(());
    }
    let transaction_status = remote["transaction_status"].as_str().unwrap_or("").to_owned();
    if transaction_status == "pending" || transaction_status.is_empty() {
        return kedaluwarsa_pakai(payment, cfg).await;
    }
    let status_code = remote["status_code"].as_str().unwrap_or("").to_owned();
    let fraud_status = remote["fraud_status"].as_str().map(str::to_owned);
    let fakta = FaktaNotifikasi {
        transaction_status: &transaction_status,
        status_code: &status_code,
        fraud_status: fraud_status.as_deref(),
    };
    let tipe = remote["payment_type"].as_str().map(str::to_owned);
    terapkan_notifikasi_payment(payment, &fakta, tipe.as_deref(), remote).await?;
    Ok(())
}

/// Sinkron satu pesanan milik pengguna langsung ke gateway/waktu.
pub async fn sinkronkan_order(order_id: &str, user_id: u64) -> Hasil<PaymentDenganInfo> {
    let payment = ambil_payment_berdasarkan_order(order_id)
        .await?
        .filter(|p| p.user_id == user_id)
        .ok_or_else(|| tidak_ada("Transaksi tidak ditemukan"))?;
    segarkan_payment(&payment).await?;
    info_satu(ambil_payment(payment.id).await?).await
}

/// Sinkron semua pesanan pending milik pengguna pada satu kursus (maks 5).
pub async fn sinkronkan_kursus(user_id: u64, course_id: u64) -> Hasil<Vec<PaymentDenganInfo>> {
    let rows = Payment::query()
        .filter(
            Payment::user_id.eq(user_id)
                & Payment::course_id.eq(course_id)
                & Payment::status.eq(StatusBayar::Pending.as_str()),
        )
        .order_by(Payment::created_at.desc())
        .order_by(Payment::id.desc())
        .limit(5)
        .get()
        .await
        .map_err(sistem)?;
    for row in &rows {
        let _ = segarkan_payment(row).await;
    }
    let ids: Vec<u64> = rows.iter().map(|r| r.id).collect();
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let mut segar = Payment::query()
        .filter(Payment::id.is_in(ids))
        .get()
        .await
        .map_err(sistem)?;
    segar.sort_by(|a, b| b.created_at.cmp(&a.created_at).then(b.id.cmp(&a.id)));
    info_payment(segar).await
}

/// Rekonsiliasi berkala: settlement yang fulfillment-nya tertunda dan
/// pesanan pending yang webhook-nya terlewat. Mengembalikan jumlah diproses.
pub async fn rekonsiliasi_pending(limit: u64) -> Hasil<u64> {
    let batas = limit.clamp(1, 100);
    let kandidat = Payment::query()
        .filter(
            (Payment::status.eq(StatusBayar::Settlement.as_str()) & Payment::fulfillment_pending.eq(true))
                | (Payment::status.eq(StatusBayar::Pending.as_str()) & Payment::created_at.le(detik_lagi(-30))),
        )
        .order_by(Payment::created_at.asc())
        .order_by(Payment::id.asc())
        .limit(500)
        .get()
        .await
        .map_err(sistem)?;
    let mut diproses = 0u64;
    for row in kandidat {
        if diproses >= batas {
            break;
        }
        let status = enum_status(&row.status);
        let layak = match status {
            StatusBayar::Settlement => row.fulfillment_pending,
            StatusBayar::Pending => {
                kandidat_rekonsiliasi(detik_sejak(row.created_at), row.last_synced_at.map(detik_sejak))
            }
            _ => false,
        };
        if !layak {
            continue;
        }
        let _ = segarkan_payment(&row).await;
        diproses += 1;
    }
    Ok(diproses)
}

// ---------------------------------------------------------------------------
// Checkout AI (API publik untuk modul AI)
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct MulaiCheckoutAi {
    pub user_id: u64,
    pub order_id: String,
    pub product_id: String,
    pub product_label: String,
    pub product_kind: String,
    pub product_amount: i64,
    pub gross_amount: i64,
}

#[derive(Clone, Debug)]
pub struct CheckoutAi {
    pub order_id: String,
    pub snap_token: String,
    pub redirect_url: String,
    pub gross_amount: i64,
    pub status: String,
}

/// Mulai checkout produk AI: simpan order pending, buat Snap bila gateway
/// terkonfigurasi (mode mock: tanpa token, dev-settle menyusul).
pub async fn mulai_checkout_ai(masuk: MulaiCheckoutAi) -> Result<CheckoutAi, Galat> {
    let jenis = periksa_checkout_ai(
        &masuk.order_id,
        &masuk.product_kind,
        masuk.product_amount,
        masuk.gross_amount,
    )?;
    let order_id = masuk.order_id.trim().to_owned();
    if let Some(_lama) = AiOrder::query()
        .filter(AiOrder::order_id.eq(order_id.clone()))
        .first()
        .await
        .map_err(sistem)?
    {
        return Err(Galat::baru(JenisGalat::Konflik, "Order sudah ada"));
    }
    let cfg = konfigurasi();
    let mut snap_token = String::new();
    let mut redirect_url = String::new();
    if gateway_terkonfigurasi(&cfg) && masuk.gross_amount > 0 {
        let pembeli = User::find(masuk.user_id).await.map_err(sistem)?;
        let url_selesai = format!("{}/ai/billing", cfg.ai_app_url);
        let mut nama_item = masuk.product_label.clone();
        nama_item.truncate(50);
        let params = json!({
            "transaction_details": { "order_id": order_id, "gross_amount": masuk.gross_amount },
            "item_details": [{
                "id": masuk.product_id,
                "price": masuk.gross_amount,
                "quantity": 1,
                "name": nama_item,
            }],
            "customer_details": {
                "first_name": pembeli.as_ref().map(|u| u.name.clone()).unwrap_or_else(|| "Pengguna".to_owned()),
                "email": pembeli.as_ref().map(|u| u.email.clone()).unwrap_or_default(),
            },
            "callbacks": { "finish": url_selesai, "error": url_selesai, "unfinish": url_selesai },
        });
        let (token, redirect) = snap_buat(&cfg, params).await?;
        snap_token = token;
        redirect_url = redirect;
    }
    create!(AiOrder {
        user_id: masuk.user_id,
        product_id: masuk.product_id.clone(),
        product_label: masuk.product_label.clone(),
        product_kind: jenis.as_str(),
        product_amount: masuk.product_amount,
        order_id: order_id.clone(),
        gross_amount: masuk.gross_amount,
        snap_token: snap_token.clone(),
        redirect_url: redirect_url.clone(),
    })
    .await
    .map_err(sistem)?;
    Ok(CheckoutAi {
        order_id,
        snap_token,
        redirect_url,
        gross_amount: masuk.gross_amount,
        status: StatusBayar::Pending.as_str().to_owned(),
    })
}

/// Dev-settle order AI (mode mock): settlement + fulfillment.
pub async fn selesaikan_order_ai_manual(order_id: &str, user_id: u64) -> Result<(), Galat> {
    let cfg = konfigurasi();
    if gateway_terkonfigurasi(&cfg) || cfg.produksi {
        return Err(tidak_valid("Endpoint pengembangan hanya untuk mode mock"));
    }
    let order = AiOrder::query()
        .filter(AiOrder::order_id.eq(order_id.to_owned()))
        .first()
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Pesanan tidak ditemukan"))?;
    if order.user_id != user_id {
        return Err(tidak_berizin("Pesanan bukan milik Anda"));
    }
    if enum_status(&order.status) == StatusBayar::Settlement {
        return selesaikan_pemenuhan_ai(&order).await;
    }
    if enum_status(&order.status) != StatusBayar::Pending {
        return Ok(());
    }
    let mut ubahan = order.clone();
    let settled_baru = Some(sekarang());
    update!(ubahan {
        status: StatusBayar::Settlement.as_str(),
        settled_at: settled_baru,
        payment_type: "mock",
        fulfillment_pending: true,
    })
    .await
    .map_err(sistem)?;
    ubahan.status = StatusBayar::Settlement.as_str().to_owned();
    ubahan.settled_at = settled_baru;
    ubahan.payment_type = "mock".to_owned();
    ubahan.fulfillment_pending = true;
    selesaikan_pemenuhan_ai(&ubahan).await
}

async fn tangani_webhook_ai(body: &NotifikasiMasuk) -> Hasil<HasilWebhook> {
    let cfg = konfigurasi();
    if !verifikasi_tanda_tangan(
        &body.order_id,
        &body.status_code,
        &body.gross_amount,
        &body.signature_key,
        &cfg.server_key,
    ) {
        return Err(tidak_berizin("Signature webhook tidak valid"));
    }
    let Some(order) = AiOrder::query()
        .filter(AiOrder::order_id.eq(body.order_id.clone()))
        .first()
        .await
        .map_err(sistem)?
    else {
        return Ok(HasilWebhook {
            handled: false,
            reason: Some("order AI tidak dikenal".to_owned()),
        });
    };
    if !nominal_cocok(&body.gross_amount, order.gross_amount) {
        return Err(tidak_valid("Nominal pembayaran tidak sesuai pesanan"));
    }
    let fakta = body.fakta();
    let Some(mapped) = petakan_status(&fakta) else {
        return Ok(HasilWebhook {
            handled: false,
            reason: Some(format!("status {} diabaikan", fakta.transaction_status)),
        });
    };
    let saat_ini = enum_status(&order.status);
    if saat_ini == StatusBayar::Settlement && mapped == StatusBayar::Settlement {
        selesaikan_pemenuhan_ai(&order).await?;
        return Ok(HasilWebhook {
            handled: true,
            reason: None,
        });
    }
    if boleh_transisi(saat_ini, mapped) {
        let mut ubahan = order.clone();
        let status_baru = mapped.as_str().to_owned();
        let tipe_baru = body.payment_type.clone().unwrap_or_else(|| ubahan.payment_type.clone());
        let payload_baru = Some(Json(body.payload_json()));
        let settled_baru = if mapped == StatusBayar::Settlement {
            Some(ubahan.settled_at.unwrap_or_else(sekarang))
        } else {
            ubahan.settled_at
        };
        let pending_baru = mapped == StatusBayar::Settlement || ubahan.fulfillment_pending;
        update!(ubahan {
            status: status_baru.clone(),
            payment_type: tipe_baru.clone(),
            webhook_payload: payload_baru.clone(),
            settled_at: settled_baru,
            fulfillment_pending: pending_baru,
        })
        .await
        .map_err(sistem)?;
        ubahan.status = status_baru;
        ubahan.payment_type = tipe_baru;
        ubahan.webhook_payload = payload_baru;
        ubahan.settled_at = settled_baru;
        ubahan.fulfillment_pending = pending_baru;
        if mapped == StatusBayar::Settlement {
            selesaikan_pemenuhan_ai(&ubahan).await?;
        }
    }
    Ok(HasilWebhook {
        handled: true,
        reason: None,
    })
}

async fn ambil_ai_order(id: u64) -> Hasil<AiOrder> {
    AiOrder::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Pesanan tidak ditemukan"))
}

/// Selesaikan fulfillment order AI (idempoten via lease), lalu invoice.
async fn selesaikan_pemenuhan_ai(order: &AiOrder) -> Hasil<()> {
    if order.fulfillment_pending {
        let fresh = ambil_ai_order(order.id).await?;
        if fresh.fulfillment_pending {
            if !boleh_klaim_pemenuhan(StatusBayar::Settlement, true, fresh.fulfillment_lease_until, sekarang()) {
                return Err(Galat::baru(
                    JenisGalat::KunciSibuk,
                    "Pembayaran sedang diproses; ulangi notifikasi",
                ));
            }
            let lease = lease_baru();
            let sampai = menit_lagi(LEASE_PEMENUHAN_MENIT);
            let lease_isi = Some(lease.clone());
            let sampai_isi = Some(sampai);
            let mut acuan = fresh.clone();
            update!(acuan {
                fulfillment_lease: lease_isi,
                fulfillment_lease_until: sampai_isi,
            })
            .await
            .map_err(sistem)?;
            match penuhi_order_ai(&fresh).await {
                Ok(()) => {
                    let mut selesai = fresh.clone();
                    update!(selesai {
                        fulfillment_pending: false,
                        fulfillment_lease: None::<String>,
                        fulfillment_lease_until: None::<Timestamp>,
                    })
                    .await
                    .map_err(sistem)?;
                }
                Err(galat) => {
                    let mut bersih = fresh.clone();
                    let _ = update!(bersih {
                        fulfillment_lease: None::<String>,
                        fulfillment_lease_until: None::<Timestamp>,
                    })
                    .await;
                    return Err(galat);
                }
            }
        }
    }
    let pembeli = User::find(order.user_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| Galat::baru(JenisGalat::Sistem, "Data invoice belum tersedia"))?;
    let settled_at = order
        .settled_at
        .ok_or_else(|| Galat::baru(JenisGalat::Sistem, "Data invoice belum tersedia"))?;
    terbitkan_invoice(InvoiceMasuk {
        order_id: order.order_id.clone(),
        user_id: order.user_id,
        buyer_name: pembeli.name,
        buyer_email: pembeli.email,
        item_title: if order.product_label.is_empty() {
            order.product_id.clone()
        } else {
            order.product_label.clone()
        },
        amount: order.gross_amount,
        discount_amount: 0,
        payment_type: if order.payment_type.is_empty() {
            "Midtrans".to_owned()
        } else {
            order.payment_type.clone()
        },
        paid_at: settled_at,
        mock: order.payment_type == "mock",
    })
    .await?;
    Ok(())
}

/// Penuhi order AI lewat kontrak kernel `PemenuhOrderAi` (implementasi
/// adaptor ke modul AI didaftarkan integrator; lihat CATATAN). Idempotensi
/// dijaga lease + status fulfillment di sini dan appliedOrderIds di sisi AI.
/// Bila kontrak belum terdaftar, galat sistem diteruskan — fulfillment
/// tetap pending dan bisa dicoba ulang setelah adaptor terdaftar.
async fn penuhi_order_ai(order: &AiOrder) -> Hasil<()> {
    let jenis = JenisProdukAi::dari_str(&order.product_kind).unwrap_or(JenisProdukAi::Topup);
    let pemenuh = laravel::resolve::<dyn PemenuhOrderAi>().await.map_err(sistem)?;
    // Semantik snapshot ai_orders (paritas applySettlement lama): untuk
    // subscription product_amount = duration_days rencana saat checkout;
    // untuk topup product_amount = nominal saldo yang dikreditkan (bukan
    // gross_amount yang bisa berbeda bila price != amount, mis. promo).
    // Top-up custom: amount == gross == nominal, jadi tetap benar.
    let jumlah_bruto = match jenis {
        JenisProdukAi::Topup => order.product_amount,
        JenisProdukAi::Subscription => order.gross_amount,
    };
    pemenuh
        .penuhi(PemenuhanAi {
            user_id: order.user_id,
            order_id: order.order_id.clone(),
            jenis: jenis.as_str().to_owned(),
            item_id: order.product_id.clone(),
            jumlah_bruto,
            durasi_hari: durasi_hari_ai(jenis, order.product_amount),
        })
        .await
}

/// Ringkasan satu order AI milik pengguna (padanan baris `ordersMine` lama).
#[derive(Clone, Debug, Serialize)]
pub struct OrderAiRingkas {
    pub id: u64,
    #[serde(rename = "productId")]
    pub product_id: String,
    #[serde(rename = "orderId")]
    pub order_id: String,
    #[serde(rename = "invoiceNumber", skip_serializing_if = "Option::is_none")]
    pub invoice_number: Option<String>,
    #[serde(rename = "grossAmount")]
    pub gross_amount: i64,
    pub status: String,
    #[serde(rename = "paymentType", skip_serializing_if = "Option::is_none")]
    pub payment_type: Option<String>,
    #[serde(rename = "settledAt", skip_serializing_if = "Option::is_none")]
    pub settled_at: Option<Timestamp>,
    #[serde(rename = "createdAt")]
    pub created_at: Timestamp,
}

/// Riwayat order AI milik pengguna (maks 20, terbaru dulu) + nomor invoice
/// bila sudah terbit. API publik untuk modul ai (`orders_me`).
pub async fn daftar_order_ai_saya(user_id: u64) -> Hasil<Vec<OrderAiRingkas>> {
    let rows = AiOrder::query()
        .filter(AiOrder::user_id.eq(user_id))
        .order_by(AiOrder::created_at.desc())
        .order_by(AiOrder::id.desc())
        .limit(20)
        .get()
        .await
        .map_err(sistem)?;
    if rows.is_empty() {
        return Ok(Vec::new());
    }
    let order_ids: Vec<String> = rows.iter().map(|r| r.order_id.clone()).collect();
    let nomor = Invoice::query()
        .filter(Invoice::order_id.is_in(order_ids))
        .get()
        .await
        .map_err(sistem)?
        .into_iter()
        .map(|inv| (inv.order_id, inv.number))
        .collect::<HashMap<_, _>>();
    Ok(rows
        .into_iter()
        .map(|r| {
            let nomor = nomor.get(&r.order_id).cloned();
            OrderAiRingkas {
                id: r.id,
                product_id: r.product_id,
                order_id: r.order_id,
                invoice_number: nomor,
                gross_amount: r.gross_amount,
                status: r.status,
                payment_type: if r.payment_type.is_empty() {
                    None
                } else {
                    Some(r.payment_type)
                },
                settled_at: r.settled_at,
                created_at: r.created_at,
            }
        })
        .collect())
}

// ---------------------------------------------------------------------------
// Invoice: terbit idempoten, antrean email, PDF
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct InvoiceMasuk {
    pub order_id: String,
    pub user_id: u64,
    pub buyer_name: String,
    pub buyer_email: String,
    pub item_title: String,
    pub amount: i64,
    pub discount_amount: i64,
    pub payment_type: String,
    pub paid_at: Timestamp,
    pub mock: bool,
}

/// Terbitkan invoice lunas secara idempoten (satu per order_id) dan picu
/// pengiriman email best-effort di latar belakang.
pub async fn terbitkan_invoice(masuk: InvoiceMasuk) -> Hasil<Invoice> {
    let invoice = match Invoice::query()
        .filter(Invoice::order_id.eq(masuk.order_id.clone()))
        .first()
        .await
        .map_err(sistem)?
    {
        Some(sudah) => sudah,
        None => create!(Invoice {
            order_id: masuk.order_id.clone(),
            number: nomor_invoice(&masuk.order_id),
            user_id: masuk.user_id,
            buyer_name: masuk.buyer_name.clone(),
            buyer_email: masuk.buyer_email.clone(),
            item_title: masuk.item_title.clone(),
            amount: masuk.amount,
            discount_amount: masuk.discount_amount,
            payment_type: masuk.payment_type.clone(),
            paid_at: masuk.paid_at,
            mock: masuk.mock,
            email_retry_at: waktu_epoch(),
        })
        .await
        .map_err(sistem)?,
    };
    let order_id = invoice.order_id.clone();
    let _handle = laravel::task::spawn(async move {
        let _ = kirim_email_invoice(&order_id).await;
    });
    Ok(invoice)
}

async fn ambil_invoice_berdasarkan_order(order_id: &str) -> Hasil<Option<Invoice>> {
    Invoice::query()
        .filter(Invoice::order_id.eq(order_id.to_owned()))
        .first()
        .await
        .map_err(sistem)
}

/// Klaim satu email invoice: belum terkirim, retry lewat, lease 5 menit.
/// ponytail: klaim baca-then-tulis belum atomik; upgrade: update kondisional.
pub async fn klaim_email_invoice(order_id: &str) -> Hasil<Option<Invoice>> {
    let Some(mut invoice) = ambil_invoice_berdasarkan_order(order_id).await? else {
        return Ok(None);
    };
    if !boleh_klaim_email(invoice.emailed_at, invoice.email_retry_at, sekarang()) {
        return Ok(None);
    }
    let lease = Some(lease_baru());
    let retry_baru = menit_lagi(LEASE_EMAIL_MENIT);
    update!(invoice {
        email_lease: lease.clone(),
        email_retry_at: retry_baru,
    })
    .await
    .map_err(sistem)?;
    invoice.email_lease = lease;
    invoice.email_retry_at = retry_baru;
    Ok(Some(invoice))
}

/// Tandai email invoice terkirim (hanya bila lease masih milik pemanggil).
pub async fn tandai_email_terkirim(order_id: &str, lease: &str) -> Hasil<()> {
    let Some(mut invoice) = ambil_invoice_berdasarkan_order(order_id).await? else {
        return Ok(());
    };
    if invoice.email_lease.as_deref() != Some(lease) {
        return Ok(());
    }
    let kini = sekarang();
    update!(invoice {
        emailed_at: Some(kini),
        email_lease: None::<String>,
    })
    .await
    .map_err(sistem)?;
    Ok(())
}

/// Tandai email invoice gagal: retry lagi 60 detik, lease dilepas.
pub async fn tandai_email_gagal(order_id: &str, lease: &str) -> Hasil<()> {
    let Some(mut invoice) = ambil_invoice_berdasarkan_order(order_id).await? else {
        return Ok(());
    };
    if invoice.email_lease.as_deref() != Some(lease) {
        return Ok(());
    }
    let retry_baru = detik_lagi(ULANG_EMAIL_DETIK);
    update!(invoice {
        email_retry_at: retry_baru,
        email_lease: None::<String>,
    })
    .await
    .map_err(sistem)?;
    Ok(())
}

fn data_pdf(invoice: &Invoice) -> DataInvoicePdf {
    DataInvoicePdf {
        nomor: invoice.number.clone(),
        order_id: invoice.order_id.clone(),
        nama_pembeli: invoice.buyer_name.clone(),
        email_pembeli: invoice.buyer_email.clone(),
        judul_item: invoice.item_title.clone(),
        jumlah: invoice.amount,
        diskon: invoice.discount_amount,
        metode: invoice.payment_type.clone(),
        label_tanggal: invoice.paid_at.to_string(),
        mock: invoice.mock,
    }
}

/// Kirim satu email invoice (klaim lease; gagal -> retry 60 detik).
pub async fn kirim_email_invoice(order_id: &str) -> Hasil<()> {
    let Some(invoice) = klaim_email_invoice(order_id).await? else {
        return Ok(());
    };
    let lease = invoice.email_lease.clone().unwrap_or_default();
    let pdf = render_pdf(&data_pdf(&invoice));
    let subjek = format!(
        "{}Pembayaran berhasil - {}",
        if invoice.mock { "[SIMULASI] " } else { "" },
        invoice.number
    );
    let isi = format!(
        "<div style=\"font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#12233b\">\
         <h1 style=\"color:#2f57ef\">MediVista</h1><h2>Pembayaran berhasil</h2>\
         <p>Halo {},</p><p>Pembayaran <strong>{}</strong> telah dikonfirmasi.</p>\
         <p>Nomor invoice: <strong>{}</strong><br>Nomor pesanan: {}<br>\
         Total dibayar: <strong>{}</strong><br>Status: <strong>{}</strong></p>\
         <p>Invoice PDF terlampir. Anda juga dapat mengunduhnya dari riwayat transaksi.</p></div>",
        escape_html(&invoice.buyer_name),
        escape_html(&invoice.item_title),
        escape_html(&invoice.number),
        escape_html(&invoice.order_id),
        format_rupiah(invoice.amount),
        if invoice.mock { "LUNAS - SIMULASI" } else { "LUNAS" },
    );
    let lampiran = Attachment::from_bytes(pdf, format!("{}.pdf", invoice.number)).content_type("application/pdf");
    let hasil = mail::to(invoice.buyer_email.clone())
        .send(Message::new().subject(subjek).html(isi).attach(lampiran))
        .await;
    match hasil {
        Ok(_) => tandai_email_terkirim(order_id, &lease).await,
        Err(galat) => {
            let _ = tandai_email_gagal(order_id, &lease).await;
            Err(Galat::baru(JenisGalat::Sistem, galat.to_string()))
        }
    }
}

/// Invoice yang emailnya belum terkirim dan sudah due untuk dicoba lagi.
pub async fn daftar_email_invoice_tertunda(limit: u64) -> Hasil<Vec<Invoice>> {
    Invoice::query()
        .filter(Invoice::emailed_at.is_null() & Invoice::email_retry_at.le(sekarang()))
        .order_by(Invoice::email_retry_at.asc())
        .order_by(Invoice::id.asc())
        .limit(limit.clamp(1, 100))
        .get()
        .await
        .map_err(sistem)
}

/// Pindai antrean email invoice (titik masuk scheduler integrator).
pub async fn kirim_email_invoice_tertunda(limit: u64) -> Hasil<u64> {
    let rows = daftar_email_invoice_tertunda(limit).await?;
    let mut terkirim = 0u64;
    for row in rows {
        if kirim_email_invoice(&row.order_id).await.is_ok() {
            terkirim += 1;
        }
    }
    Ok(terkirim)
}

/// Bytes PDF invoice untuk pemilik/admin; mengembalikan (nama berkas, bytes).
pub async fn pdf_invoice(order_id: &str, user_id: u64, admin: bool) -> Hasil<(String, Vec<u8>)> {
    let invoice = ambil_invoice_berdasarkan_order(order_id)
        .await?
        .filter(|inv| admin || inv.user_id == user_id)
        .ok_or_else(|| tidak_ada("Invoice tidak ditemukan"))?;
    let nama = format!("{}.pdf", invoice.number);
    Ok((nama, render_pdf(&data_pdf(&invoice))))
}

// ---------------------------------------------------------------------------
// Payout admin
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct PayoutBaru {
    pub mentor_id: u64,
    pub amount: i64,
    pub bank_info: String,
}

#[derive(Clone, Debug)]
pub struct PayoutDenganMentor {
    pub payout: Payout,
    pub mentor_name: Option<String>,
}

async fn info_payout(rows: Vec<Payout>) -> Hasil<Vec<PayoutDenganMentor>> {
    if rows.is_empty() {
        return Ok(Vec::new());
    }
    let mentor_ids: Vec<u64> = rows
        .iter()
        .map(|r| r.mentor_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let nama = User::query()
        .filter(User::id.is_in(mentor_ids))
        .get()
        .await
        .map_err(sistem)?
        .into_iter()
        .map(|u| (u.id, u.name))
        .collect::<HashMap<_, _>>();
    Ok(rows
        .into_iter()
        .map(|payout| PayoutDenganMentor {
            mentor_name: nama.get(&payout.mentor_id).cloned(),
            payout,
        })
        .collect())
}

async fn kirim_email_payout(mentor: &User, payout: &Payout) {
    let isi = format!(
        "<p>Halo {}, pencairan dana sebesar <b>{}</b> ke {} telah diproses. Terima kasih!</p>",
        escape_html(&mentor.name),
        format_rupiah(payout.amount),
        escape_html(&payout.bank_info),
    );
    let _ = mail::to(mentor.email.clone())
        .send(Message::new().subject("Payout Anda telah dikirim").html(isi))
        .await;
}

/// Catat payout sudah dibayar langsung oleh admin (+email +audit).
pub async fn buat_payout_admin(pelaku: &Pelaku, masuk: &PayoutBaru) -> Hasil<PayoutDenganMentor> {
    pastikan_admin(pelaku)?;
    let bank_info = periksa_pembuatan_payout(masuk.amount, &masuk.bank_info)?;
    let mentor = User::find(masuk.mentor_id)
        .await
        .map_err(sistem)?
        .filter(|u| u.role == Role::Mentor)
        .ok_or_else(|| tidak_ada("Mentor tidak ditemukan"))?;
    let row = create!(Payout {
        mentor_id: masuk.mentor_id,
        amount: masuk.amount,
        status: StatusPayout::Paid.as_str(),
        bank_info,
        processed_by: Some(pelaku.user_id),
        processed_at: Some(sekarang()),
    })
    .await
    .map_err(sistem)?;
    kirim_email_payout(&mentor, &row).await;
    pengaturan_actions::catat_audit(
        AuditMasuk {
            aktor_id: pelaku.user_id.to_string(),
            peran: "admin".to_owned(),
            aksi: "payout.create_paid".to_owned(),
            tipe_target: "payout".to_owned(),
            id_target: row.id.to_string(),
        },
        json!({ "mentor_id": masuk.mentor_id, "amount": masuk.amount }),
    )
    .await;
    Ok(PayoutDenganMentor {
        mentor_name: Some(mentor.name),
        payout: row,
    })
}

fn status_payout_valid(status: Option<&str>) -> Hasil<Option<StatusPayout>> {
    match status {
        None => Ok(None),
        Some(teks) => StatusPayout::dari_str(teks)
            .map(Some)
            .ok_or_else(|| tidak_valid("Status payout tidak dikenal")),
    }
}

/// Daftar payout admin (filter status opsional).
pub async fn daftar_payout_admin(
    pelaku: &Pelaku,
    status: Option<&str>,
    page: Option<u64>,
    limit: Option<u64>,
) -> Hasil<(Vec<PayoutDenganMentor>, u64)> {
    pastikan_admin(pelaku)?;
    let status = status_payout_valid(status)?;
    let page = page.unwrap_or(1).clamp(1, 100);
    let limit = limit.unwrap_or(50).clamp(1, 100);
    let offset = (page - 1) * limit;
    let syarat = |query: laravel::db::Builder<Payout>| match status {
        Some(s) => query.filter(Payout::status.eq(s.as_str())),
        None => query,
    };
    let total = syarat(Payout::query()).count().await.map_err(sistem)?;
    let rows = syarat(Payout::query())
        .order_by(Payout::created_at.desc())
        .order_by(Payout::id.desc())
        .limit(limit)
        .offset(offset)
        .get()
        .await
        .map_err(sistem)?;
    Ok((info_payout(rows).await?, total))
}

/// Ekspor payout CSV (maks 5000 baris, terbaru dulu).
pub async fn ekspor_payout_csv(pelaku: &Pelaku, status: Option<&str>) -> Hasil<String> {
    pastikan_admin(pelaku)?;
    let status = status_payout_valid(status)?;
    let mut query = Payout::query().filter(Payout::id.gt(0));
    if let Some(s) = status {
        query = query.filter(Payout::status.eq(s.as_str()));
    }
    let rows = query
        .order_by(Payout::created_at.desc())
        .order_by(Payout::id.desc())
        .limit(5000)
        .get()
        .await
        .map_err(sistem)?;
    let mentor_ids: Vec<u64> = rows
        .iter()
        .map(|r| r.mentor_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let nama = if mentor_ids.is_empty() {
        HashMap::new()
    } else {
        User::query()
            .filter(User::id.is_in(mentor_ids))
            .get()
            .await
            .map_err(sistem)?
            .into_iter()
            .map(|u| (u.id, u.name))
            .collect::<HashMap<_, _>>()
    };
    let header = [
        "id",
        "mentor_id",
        "mentor_name",
        "amount",
        "status",
        "bank_info",
        "admin_note",
        "processed_at",
        "created_at",
    ]
    .map(str::to_owned);
    let mut hasil = baris_csv(&header);
    for row in rows {
        let sel = [
            row.id.to_string(),
            row.mentor_id.to_string(),
            nama.get(&row.mentor_id).cloned().unwrap_or_default(),
            row.amount.to_string(),
            row.status.clone(),
            row.bank_info.clone(),
            row.admin_note.clone(),
            row.processed_at.map(|t| t.to_string()).unwrap_or_default(),
            row.created_at.to_string(),
        ];
        hasil.push('\n');
        hasil.push_str(&baris_csv(&sel));
    }
    Ok(hasil)
}

async fn ambil_payout_pending(id: u64) -> Hasil<Payout> {
    let payout = Payout::find(id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Payout tidak ditemukan"))?;
    let status = StatusPayout::dari_str(&payout.status).unwrap_or(StatusPayout::Pending);
    if !boleh_diproses(status) {
        return Err(tidak_valid("Payout ini sudah diproses sebelumnya"));
    }
    Ok(payout)
}

/// Bayar payout pending oleh admin (+email +audit).
pub async fn bayar_payout(pelaku: &Pelaku, id: u64) -> Hasil<PayoutDenganMentor> {
    pastikan_admin(pelaku)?;
    let mut payout = ambil_payout_pending(id).await?;
    let processed_baru = Some(sekarang());
    update!(payout {
        status: StatusPayout::Paid.as_str(),
        processed_by: Some(pelaku.user_id),
        processed_at: processed_baru,
    })
    .await
    .map_err(sistem)?;
    payout.status = StatusPayout::Paid.as_str().to_owned();
    payout.processed_by = Some(pelaku.user_id);
    payout.processed_at = processed_baru;
    if let Ok(Some(mentor)) = User::find(payout.mentor_id).await.map_err(sistem) {
        kirim_email_payout(&mentor, &payout).await;
    }
    pengaturan_actions::catat_audit(
        AuditMasuk {
            aktor_id: pelaku.user_id.to_string(),
            peran: "admin".to_owned(),
            aksi: "payout.pay".to_owned(),
            tipe_target: "payout".to_owned(),
            id_target: payout.id.to_string(),
        },
        json!({ "amount": payout.amount }),
    )
    .await;
    Ok(PayoutDenganMentor {
        mentor_name: None,
        payout,
    })
}

/// Tolak payout pending oleh admin (+audit).
pub async fn tolak_payout(pelaku: &Pelaku, id: u64, alasan: &str) -> Hasil<PayoutDenganMentor> {
    pastikan_admin(pelaku)?;
    let alasan = periksa_penolakan_payout(alasan)?;
    let mut payout = ambil_payout_pending(id).await?;
    let processed_baru = Some(sekarang());
    update!(payout {
        status: StatusPayout::Rejected.as_str(),
        admin_note: alasan.clone(),
        processed_by: Some(pelaku.user_id),
        processed_at: processed_baru,
    })
    .await
    .map_err(sistem)?;
    payout.status = StatusPayout::Rejected.as_str().to_owned();
    payout.admin_note = alasan.clone();
    payout.processed_by = Some(pelaku.user_id);
    payout.processed_at = processed_baru;
    pengaturan_actions::catat_audit(
        AuditMasuk {
            aktor_id: pelaku.user_id.to_string(),
            peran: "admin".to_owned(),
            aksi: "payout.reject".to_owned(),
            tipe_target: "payout".to_owned(),
            id_target: payout.id.to_string(),
        },
        json!({ "note": alasan }),
    )
    .await;
    Ok(PayoutDenganMentor {
        mentor_name: None,
        payout,
    })
}
