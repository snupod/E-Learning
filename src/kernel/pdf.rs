//! Penulis PDF 1.4 minimal tanpa kompresi (Helvetica bawaan).
//!
//! Dipakai domain modul yang perlu menghasilkan dokumen PDF ringan
//! (invoice pembayaran, sertifikat belajar) tanpa dependensi tambahan.
//! Karakter non-ASCII diganti `?` karena font bawaan tidak dijamin memuatnya.

/// Escape teks untuk literal string PDF: garis miring dan kurung di-escape,
/// karakter kontrol/non-ASCII diganti `?`.
fn lolos_pdf(teks: &str) -> String {
    let mut hasil = String::with_capacity(teks.len());
    for kar in teks.chars() {
        match kar {
            '\\' => hasil.push_str("\\\\"),
            '(' => hasil.push_str("\\("),
            ')' => hasil.push_str("\\)"),
            kar if kar.is_ascii() && !kar.is_control() => hasil.push(kar),
            _ => hasil.push('?'),
        }
    }
    hasil
}

/// Render PDF 1.4 satu halaman berisi baris teks Helvetica seukuran
/// `ukuran_font`: katalog, halaman, satu stream teks, dan font bawaan.
/// Offset xref dihitung dari posisi objek yang sebenarnya.
pub fn render_pdf_teks(baris: &[String], ukuran_font: u32) -> Vec<u8> {
    let tinggi_baris = ukuran_font + 4;
    let mut stream = format!("BT /F1 {ukuran_font} Tf {tinggi_baris} TL 48 800 Td\n");
    for baris in baris {
        stream.push_str(&format!("({}) Tj T*\n", lolos_pdf(baris)));
    }
    stream.push_str("ET\n");

    let objek: [String; 5] = [
        "<< /Type /Catalog /Pages 2 0 R >>".to_owned(),
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>".to_owned(),
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R \
         /Resources << /Font << /F1 5 0 R >> >> >>"
            .to_owned(),
        format!("<< /Length {} >>\nstream\n{stream}endstream", stream.len()),
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>".to_owned(),
    ];

    let mut dokumen = Vec::from(&b"%PDF-1.4\n"[..]);
    let mut offsets = [0usize; 5];
    for (i, isi) in objek.iter().enumerate() {
        offsets[i] = dokumen.len();
        dokumen.extend_from_slice(format!("{} 0 obj\n{isi}\nendobj\n", i + 1).as_bytes());
    }
    let xref = dokumen.len();
    let mut xref_teks = format!("xref\n0 {}\n", objek.len() + 1);
    xref_teks.push_str("0000000000 65535 f \n");
    for offset in offsets {
        xref_teks.push_str(&format!("{offset:010} 00000 n \n"));
    }
    xref_teks.push_str(&format!(
        "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n",
        objek.len() + 1
    ));
    dokumen.extend_from_slice(xref_teks.as_bytes());
    dokumen
}
