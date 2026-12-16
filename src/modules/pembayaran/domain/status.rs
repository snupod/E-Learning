//! Status pembayaran, pemetaan status gateway, transisi yang sah, fee
//! platform, pencocokan nominal, dan batas kedaluwarsa rekonsiliasi.
//! Padanan `midtrans.utils.ts` lama dan potongan service pembayaran lama.

use jiff::Timestamp;

use crate::kernel::galat::{Galat, JenisGalat};

/// Status transaksi (`payments.status` / `ai_orders.status`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum StatusBayar {
    #[default]
    Pending,
    Settlement,
    Expire,
    Cancel,
    Deny,
    Refund,
}

impl StatusBayar {
    pub const SEMUA: [StatusBayar; 6] = [
        StatusBayar::Pending,
        StatusBayar::Settlement,
        StatusBayar::Expire,
        StatusBayar::Cancel,
        StatusBayar::Deny,
        StatusBayar::Refund,
    ];

    pub fn as_str(&self) -> &'static str {
        match self {
            StatusBayar::Pending => "pending",
            StatusBayar::Settlement => "settlement",
            StatusBayar::Expire => "expire",
            StatusBayar::Cancel => "cancel",
            StatusBayar::Deny => "deny",
            StatusBayar::Refund => "refund",
        }
    }

    pub fn dari_str(teks: &str) -> Option<StatusBayar> {
        StatusBayar::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Status payout (`payouts.status`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum StatusPayout {
    #[default]
    Pending,
    Paid,
    Rejected,
}

impl StatusPayout {
    pub const SEMUA: [StatusPayout; 3] = [StatusPayout::Pending, StatusPayout::Paid, StatusPayout::Rejected];

    pub fn as_str(&self) -> &'static str {
        match self {
            StatusPayout::Pending => "pending",
            StatusPayout::Paid => "paid",
            StatusPayout::Rejected => "rejected",
        }
    }

    pub fn dari_str(teks: &str) -> Option<StatusPayout> {
        StatusPayout::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Jenis produk order AI (`ai_orders.product_kind`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum JenisProdukAi {
    Subscription,
    Topup,
}

impl JenisProdukAi {
    pub const SEMUA: [JenisProdukAi; 2] = [JenisProdukAi::Subscription, JenisProdukAi::Topup];

    pub fn as_str(&self) -> &'static str {
        match self {
            JenisProdukAi::Subscription => "subscription",
            JenisProdukAi::Topup => "topup",
        }
    }

    pub fn dari_str(teks: &str) -> Option<JenisProdukAi> {
        JenisProdukAi::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Fakta notifikasi gateway untuk pemetaan status.
#[derive(Clone, Copy, Debug)]
pub struct FaktaNotifikasi<'a> {
    pub transaction_status: &'a str,
    pub status_code: &'a str,
    pub fraud_status: Option<&'a str>,
}

/// Petakan status gateway ke status internal.
/// `capture`/`settlement` hanya menjadi settlement bila fraud accept
/// (settlement tanpa fraud_status dianggap accept, paritas lama).
pub fn petakan_status(fakta: &FaktaNotifikasi<'_>) -> Option<StatusBayar> {
    if fakta.transaction_status == "capture" {
        return if fakta.status_code == "200" && fakta.fraud_status == Some("accept") {
            Some(StatusBayar::Settlement)
        } else {
            None
        };
    }
    if fakta.transaction_status == "settlement" {
        return if fakta.status_code == "200" && matches!(fakta.fraud_status, None | Some("accept")) {
            Some(StatusBayar::Settlement)
        } else {
            None
        };
    }
    match fakta.transaction_status {
        "pending" => Some(StatusBayar::Pending),
        "deny" => Some(StatusBayar::Deny),
        "cancel" => Some(StatusBayar::Cancel),
        "expire" => Some(StatusBayar::Expire),
        "refund" | "partial_refund" => Some(StatusBayar::Refund),
        _ => None,
    }
}

/// Transisi status yang sah (paritas `canTransitionPayment` lama):
/// refund terminal; settlement hanya boleh ke refund; pending hanya
/// boleh datang dari pending; selain itu bebas.
pub fn boleh_transisi(saat_ini: StatusBayar, masuk: StatusBayar) -> bool {
    if saat_ini == StatusBayar::Refund {
        return false;
    }
    if saat_ini == StatusBayar::Settlement {
        return masuk == StatusBayar::Refund;
    }
    if masuk == StatusBayar::Pending {
        return saat_ini == StatusBayar::Pending;
    }
    true
}

/// Fee platform: dibulatkan seperti `Math.round` lama (setengah ke atas
/// untuk nilai positif), persen dijepit 0..100, hasil tidak negatif.
pub fn hitung_fee(gross: i64, persen: f64) -> i64 {
    if gross <= 0 {
        return 0;
    }
    let persen = persen.clamp(0.0, 100.0);
    ((gross as f64 * persen / 100.0).round() as i64).clamp(0, gross)
}

/// Net mentor = gross - fee.
pub fn hitung_net(gross: i64, persen: f64) -> i64 {
    gross - hitung_fee(gross, persen)
}

/// Cocokkan nominal webhook (teks desimal gateway) dengan nominal pesanan:
/// bentuk harus digit dengan opsional 1-2 digit desimal, nilai harus sama.
pub fn nominal_cocok(teks: &str, diharapkan: i64) -> bool {
    if diharapkan < 0 {
        return false;
    }
    let Some(sen_diberikan) = sen_dari_teks(teks) else {
        return false;
    };
    sen_diberikan == (diharapkan as i128) * 100
}

fn sen_dari_teks(teks: &str) -> Option<i128> {
    let teks = teks.trim();
    if teks.is_empty() || teks.len() > 24 {
        return None;
    }
    let (bagian_bulat, bagian_desimal) = match teks.split_once('.') {
        Some((bulat, desimal)) => (bulat, Some(desimal)),
        None => (teks, None),
    };
    if bagian_bulat.is_empty() || !bagian_bulat.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let mut sen: i128 = bagian_bulat.parse().ok()?;
    sen *= 100;
    if let Some(desimal) = bagian_desimal {
        if desimal.is_empty() || desimal.len() > 2 || !desimal.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let nilai: i128 = desimal.parse().ok()?;
        sen += if desimal.len() == 1 { nilai * 10 } else { nilai };
    }
    Some(sen)
}

/// Toleransi kedaluwarsa paksa rekonsiliasi: 5 menit setelah batas bayar.
pub const TOLERANSI_KEDALUWARSA_DTK: i64 = 300;

/// Benarkah pesanan pending sudah wajib expire paksa?
pub fn kedaluwarsa_paksa(umur_dtk: i64, batas_jam: i64) -> bool {
    let batas = batas_jam.max(1) * 3600;
    umur_dtk > batas + TOLERANSI_KEDALUWARSA_DTK
}

/// Menit lease fulfillment settlement (120 detik paritas lama).
pub const LEASE_PEMENUHAN_MENIT: i64 = 2;

/// Bolehkah pemenuhan diklaim sekarang? Syarat: settlement yang masih
/// pending pemenuhannya dan lease bebas/kedaluwarsa.
pub fn boleh_klaim_pemenuhan(
    status: StatusBayar,
    fulfillment_pending: bool,
    lease_until: Option<Timestamp>,
    sekarang: Timestamp,
) -> bool {
    if status != StatusBayar::Settlement || !fulfillment_pending {
        return false;
    }
    match lease_until {
        None => true,
        Some(batas) => batas <= sekarang,
    }
}

/// Umur kandidat rekonsiliasi pending: berumur > 30 dtk, dan (masih baru
/// < 30 mnt, belum pernah disinkron, atau sinkron terakhir > 15 mnt lalu).
pub fn kandidat_rekonsiliasi(umur_dtk: i64, umur_sinkron_dtk: Option<i64>) -> bool {
    if umur_dtk <= 30 {
        return false;
    }
    umur_dtk <= 30 * 60 || umur_sinkron_dtk.is_none_or(|umur| umur >= 15 * 60)
}

/// Ubah teks status menjadi enum; teks tak dikenal adalah galat masukan.
pub fn status_valid(teks: &str) -> Result<StatusBayar, Galat> {
    StatusBayar::dari_str(teks).ok_or_else(|| Galat::baru(JenisGalat::TidakValid, "Status pembayaran tidak dikenal"))
}
