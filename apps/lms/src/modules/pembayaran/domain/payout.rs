//! Validasi payout admin dan pembantu CSV (ekspor pendapatan & payout).

use crate::kernel::galat::{Galat, JenisGalat};

use super::status::StatusPayout;

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

/// Nominal minimum pencatatan payout admin langsung (paritas skema lama).
pub const MIN_PEMBAYARAN_ADMIN: i64 = 1_000;

/// Validasi pembuatan payout oleh admin; mengembalikan info bank ternormalisasi.
pub fn periksa_pembuatan_payout(jumlah: i64, info_bank: &str) -> Result<String, Galat> {
    if jumlah < MIN_PEMBAYARAN_ADMIN {
        return Err(tidak_valid("Minimal pencatatan Rp 1.000"));
    }
    let info_bank = info_bank.trim();
    if info_bank.chars().count() < 5 || info_bank.chars().count() > 200 {
        return Err(tidak_valid("Isi nama bank, nomor rekening, dan nama pemilik"));
    }
    Ok(info_bank.to_owned())
}

/// Validasi penolakan payout; mengembalikan alasan ternormalisasi.
pub fn periksa_penolakan_payout(alasan: &str) -> Result<String, Galat> {
    let alasan = alasan.trim();
    if alasan.chars().count() < 5 {
        return Err(tidak_valid("Alasan penolakan minimal 5 karakter"));
    }
    if alasan.chars().count() > 300 {
        return Err(tidak_valid("Alasan penolakan maksimal 300 karakter"));
    }
    Ok(alasan.to_owned())
}

/// Hanya payout pending yang boleh dibayar/ditolak.
pub fn boleh_diproses(status: StatusPayout) -> bool {
    status == StatusPayout::Pending
}

/// Escape satu sel CSV: selalu dikutip, tanda kutip digandakan (paritas lama).
pub fn escape_csv(nilai: &str) -> String {
    format!("\"{}\"", nilai.replace('"', "\"\""))
}

/// Satu baris CSV dari sel-selnya.
pub fn baris_csv(sel: &[String]) -> String {
    sel.iter().map(|s| escape_csv(s)).collect::<Vec<_>>().join(",")
}
