//! Uji adaptor S3/MinIO nyata (integrasi batch 2): bentuk URL presign
//! ditandatangani disk publik tanpa network; roundtrip penuh hanya bila
//! MinIO lokal hidup.

use app::kernel::kontrak::penyimpan::Penyimpan;
use laravel::http::client;
use laravel::storage::Bytes;
use laravel::testing::prelude::*;

/// Offline: presign download lokal, tanpa memanggil MinIO. URL bertanda
/// tangan untuk endpoint publik path-style + bucket + key, kedaluwarsa
/// sesuai TTL yang diminta.
#[laravel::test]
async fn bentuk_url_presign_download_publik(app: Application) -> laravel::Result<()> {
    let penyimpan = app.resolve::<dyn Penyimpan>().await;

    let tautan = penyimpan
        .presign_download("image/uji-integrasi.png", 3600)
        .await
        .expect("presign download offline harus sukses");

    assert_eq!(tautan.kedaluwarsa_dtk, 3600);
    assert!(
        tautan
            .url
            .starts_with("http://127.0.0.1:9000/lms-media/image/uji-integrasi.png?"),
        "url presign tak berpola endpoint publik path-style: {}",
        tautan.url
    );
    assert!(
        tautan.url.contains("X-Amz-Signature="),
        "url presign tanpa tanda tangan: {}",
        tautan.url
    );
    let kedaluwarsa: u64 = tautan
        .url
        .split("X-Amz-Expires=")
        .nth(1)
        .and_then(|sisa| sisa.split('&').next())
        .and_then(|angka| angka.parse().ok())
        .expect("url presign harus membawa X-Amz-Expires numerik");
    assert!(
        (3500..=3600).contains(&kedaluwarsa),
        "X-Amz-Expires di luar rentang TTL 3600: {kedaluwarsa}"
    );

    let unggah = penyimpan
        .presign_upload("image/uji-integrasi.png", "image/png", 5, 900)
        .await
        .expect("presign upload offline harus sukses");
    assert!(
        unggah
            .url
            .starts_with("http://127.0.0.1:9000/lms-media/image/uji-integrasi.png?"),
        "url presign unggah tak berpola: {}",
        unggah.url
    );
    assert!(unggah.url.contains("X-Amz-Signature="), "url unggah tanpa tanda tangan");

    Ok(())
}

/// Network: butuh MinIO lokal di 127.0.0.1:9000 dengan bucket `lms-media`.
/// PUT lewat presign unggah, lalu GET lewat presign download harus kembali
/// isi yang sama, dan head internal melaporkan ukuran nyata.
#[laravel::test]
#[ignore = "butuh MinIO lokal 127.0.0.1:9000 (bucket lms-media); jalankan: cargo test --test media -- --ignored presign_download_minio_lokal"]
async fn presign_download_minio_lokal(app: Application) -> laravel::Result<()> {
    let penyimpan = app.resolve::<dyn Penyimpan>().await;
    let kunci = "image/uji-integrasi-batch2.png";
    let isi: &[u8] = b"isi-uji";

    let unggah = penyimpan
        .presign_upload(kunci, "image/png", isi.len() as u64, 900)
        .await
        .expect("presign upload harus sukses");
    let terunggah = client::put(unggah.url.clone())
        .body(Bytes::copy_from_slice(isi), "image/png")
        .await?;
    assert!(terunggah.successful(), "PUT presign gagal: {}", terunggah.status());

    let kepala = penyimpan
        .head(kunci)
        .await
        .expect("head harus sukses")
        .expect("objek harus ada setelah PUT presign");
    assert_eq!(kepala.ukuran_bytes, isi.len() as u64);

    let tautan = penyimpan
        .presign_download(kunci, 3600)
        .await
        .expect("presign download harus sukses");
    let terunduh = client::get(tautan.url.clone()).await?;
    assert!(terunduh.successful(), "GET presign gagal: {}", terunduh.status());
    assert_eq!(terunduh.bytes().as_ref(), isi);

    Ok(())
}
