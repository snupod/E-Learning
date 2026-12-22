use std::time::{Duration, Instant};

use app::modules::pembayaran::domain::{DataInvoicePdf, format_rupiah, nomor_invoice, render_pdf};
use app::testing::performa::periksa;

fn data() -> DataInvoicePdf {
    DataInvoicePdf {
        nomor: "INV-ABCDEF0123456789ABCDEF01".to_owned(),
        order_id: "lms-456789-654321-1700000000000".to_owned(),
        nama_pembeli: "Budi (Performa)".to_owned(),
        email_pembeli: "budi@contoh.id".to_owned(),
        judul_item: "Kursus Rust Dasar".to_owned(),
        jumlah: 135_000,
        diskon: 15_000,
        metode: "bank_transfer".to_owned(),
        label_tanggal: "2026-12-16T03:00:00Z".to_owned(),
        mock: false,
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pembayaran_invoice() {
    let data = data();
    let mulai = Instant::now();

    for _ in 0..200 {
        let pdf = render_pdf(&data);
        assert!(pdf.starts_with(b"%PDF-1.4"));
        assert!(pdf.ends_with(b"%%EOF\n"));
    }
    for i in 0..100_000i64 {
        assert!(nomor_invoice(&format!("order-{i}")).starts_with("INV-"));
        assert!(format_rupiah(i * 1_000).starts_with("Rp"));
    }

    periksa("pembayaran_invoice", Duration::from_secs(5), mulai.elapsed());
}
