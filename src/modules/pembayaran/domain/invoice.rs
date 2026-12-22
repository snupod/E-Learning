//! Invoice: nomor deterministik, format rupiah, klaim email, dan penulis
//! PDF 1.4 minimal tanpa kompresi (Helvetica bawaan).

use jiff::Timestamp;

use super::hash::sha256_hex;

/// Nomor invoice deterministik (paritas lama):
/// `INV-` + 24 hex pertama SHA-256(order_id) uppercase.
pub fn nomor_invoice(order_id: &str) -> String {
    let hex = sha256_hex(order_id);
    format!("INV-{}", hex[..24].to_ascii_uppercase())
}

/// Epoch untuk email_retry_at awal (antrean email langsung due).
pub fn waktu_epoch() -> Timestamp {
    "1970-01-01T00:00:00Z".parse().expect("epoch valid")
}

/// Menit lease klaim email invoice (paritas lama: retry_at = +5 menit saat klaim).
pub const LEASE_EMAIL_MENIT: i64 = 5;

/// Detik jeda percobaan ulang email setelah gagal (paritas lama).
pub const ULANG_EMAIL_DETIK: i64 = 60;

/// Bolehkah email invoice diklaim sekarang? Belum pernah terkirim dan
/// waktu percobaan ulang sudah lewat.
pub fn boleh_klaim_email(emailed_at: Option<Timestamp>, retry_at: Timestamp, sekarang: Timestamp) -> bool {
    emailed_at.is_none() && retry_at <= sekarang
}

/// Format rupiah gaya id-ID: titik ribuan, tanpa desimal (lengkap `Rp`).
pub fn format_rupiah(nilai: i64) -> String {
    let negatif = nilai < 0;
    let mut digit = nilai.unsigned_abs().to_string();
    let mut hasil = String::new();
    while digit.len() > 3 {
        let (depan, belakang) = digit.split_at(digit.len() - 3);
        hasil = format!(".{belakang}{hasil}");
        digit = depan.to_owned();
    }
    format!("{}{digit}{hasil}", if negatif { "-Rp" } else { "Rp" })
}

/// Data teks untuk PDF invoice (snapshot, tanpa tipe model).
#[derive(Clone, Debug)]
pub struct DataInvoicePdf {
    pub nomor: String,
    pub order_id: String,
    pub nama_pembeli: String,
    pub email_pembeli: String,
    pub judul_item: String,
    pub jumlah: i64,
    pub diskon: i64,
    pub metode: String,
    pub label_tanggal: String,
    pub mock: bool,
}

/// Baris-baris teks PDF (satu baris = satu penempatan teks).
pub fn baris_pdf(data: &DataInvoicePdf) -> Vec<String> {
    let mut baris = vec![
        "INVOICE / BUKTI PEMBAYARAN".to_owned(),
        if data.mock {
            "LUNAS - SIMULASI".to_owned()
        } else {
            "LUNAS".to_owned()
        },
        format!("Nomor invoice: {}", data.nomor),
        format!("Nomor pesanan: {}", data.order_id),
        format!("Tanggal pembayaran: {}", data.label_tanggal),
        format!("Metode pembayaran: {}", data.metode),
        format!("Dibayarkan oleh: {} <{}>", data.nama_pembeli, data.email_pembeli),
        format!("Rincian pembelian: {}", data.judul_item),
        format!("Harga sebelum diskon: {}", format_rupiah(data.jumlah + data.diskon)),
    ];
    if data.diskon > 0 {
        baris.push(format!("Diskon: {}", format_rupiah(data.diskon)));
    }
    baris.push(format!("Total dibayar: {}", format_rupiah(data.jumlah)));
    baris.push("Terima kasih. Simpan dokumen ini sebagai bukti pembayaran Anda.".to_owned());
    if data.mock {
        baris.push("Dokumen simulasi pengembangan; tidak mencatat pembayaran uang sungguhan.".to_owned());
    }
    baris
}

/// Render PDF 1.4 minimal tidak terkompresi lewat penulis teks kernel
/// (Helvetica 12, sama seperti dokumen invoice sebelumnya).
pub fn render_pdf(data: &DataInvoicePdf) -> Vec<u8> {
    crate::kernel::pdf::render_pdf_teks(&baris_pdf(data), 12)
}
