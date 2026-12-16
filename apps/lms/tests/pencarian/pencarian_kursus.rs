use std::collections::HashSet;

use app::kernel::galat::JenisGalat;
use app::modules::pencarian::domain::{
    DURASI_TERBUKA_MS, FaktaKursusDokumen, Pemutus, PermintaanPencarian, Urutan, UrutanEs, bangun_kueri_es,
    buat_dokumen, normalisasi, saringan_fallback,
};

fn fakta() -> FaktaKursusDokumen {
    FaktaKursusDokumen {
        id: 42,
        title: "Belajar Rust".to_owned(),
        slug: "belajar-rust".to_owned(),
        summary: "Rust dari nol".to_owned(),
        description: "Deskripsi lengkap".to_owned(),
        price: 150_000,
        currency: "IDR".to_owned(),
        status: "published".to_owned(),
        students_count: 120,
        rating_avg: 4.8,
        rating_count: 30,
        mentor_name: Some("Bu Sari".to_owned()),
        category_id: Some(7),
        category_name: Some("Pemrograman".to_owned()),
        difficulty: "beginner".to_owned(),
        language: "id".to_owned(),
        thumbnail_key: "thumbs/42.webp".to_owned(),
        featured: true,
        created_at: "2026-01-02T03:04:05Z".to_owned(),
    }
}

#[test]
fn alur_pencarian_kursus() {
    let permintaan = PermintaanPencarian {
        q: Some("  rust  ".to_owned()),
        page: Some(2),
        limit: Some(10),
        sort: Some(Urutan::Populer),
        ..PermintaanPencarian::default()
    };
    let normal = normalisasi(&permintaan).expect("parameter sah");
    assert_eq!(normal.q.as_deref(), Some("rust"));
    assert_eq!(normal.offset(), 10);

    let kueri = bangun_kueri_es(&normal);
    assert_eq!(kueri.dari, 10);
    assert_eq!(kueri.ukuran, 10);
    assert_eq!(kueri.urutan, UrutanEs::Populer);

    let saringan = saringan_fallback(&normal);
    assert!(saringan.populer);
    assert_eq!(saringan.offset, 10);
    assert_eq!(saringan.limit, 10);

    // Struktur kueri dan saringan dapat di-hash (dipakai/dibandingkan utuh).
    let mut himpunan_kueri = HashSet::new();
    himpunan_kueri.insert(kueri.clone());
    assert!(himpunan_kueri.contains(&kueri));
    let mut himpunan_saringan = HashSet::new();
    himpunan_saringan.insert(saringan.clone());
    assert!(himpunan_saringan.contains(&saringan));
}

#[test]
fn sukses_pencarian_kursus_dokumen_lengkap() {
    let dokumen = buat_dokumen(&fakta());
    assert_eq!(dokumen.id, "42");
    assert_eq!(dokumen.title, "Belajar Rust");
    assert_eq!(dokumen.price, 150_000);
    assert!(!dokumen.is_free);
    assert_eq!(dokumen.students_count, 120);
    assert_eq!(dokumen.rating_avg, 4.8);
    assert_eq!(dokumen.rating_count, 30);
    assert_eq!(dokumen.mentor_name, "Bu Sari");
    assert_eq!(dokumen.category_name, "Pemrograman");
    assert_eq!(dokumen.category_id, "7");
    assert_eq!(dokumen.thumbnail_key, "thumbs/42.webp");
    assert!(dokumen.featured);
    assert_eq!(dokumen.created_at, "2026-01-02T03:04:05Z");
}

#[test]
fn sukses_pencarian_kursus_dokumen_bawaan() {
    let mut fakta = fakta();
    fakta.price = 0;
    fakta.currency.clear();
    fakta.difficulty.clear();
    fakta.language.clear();
    fakta.mentor_name = None;
    fakta.category_id = None;
    fakta.category_name = None;
    let dokumen = buat_dokumen(&fakta);
    assert!(dokumen.is_free);
    assert_eq!(dokumen.currency, "IDR");
    assert_eq!(dokumen.difficulty, "beginner");
    assert_eq!(dokumen.language, "id");
    assert_eq!(dokumen.mentor_name, "Mentor");
    assert_eq!(dokumen.category_name, "-");
    assert_eq!(dokumen.category_id, "");
}

#[test]
fn sukses_pencarian_kursus_kueri_skor() {
    let dengan_kata = normalisasi(&PermintaanPencarian {
        q: Some("rust".to_owned()),
        ..PermintaanPencarian::default()
    })
    .expect("sah");
    assert_eq!(bangun_kueri_es(&dengan_kata).urutan, UrutanEs::Skor);

    let tanpa_kata = normalisasi(&PermintaanPencarian::default()).expect("sah");
    assert_eq!(bangun_kueri_es(&tanpa_kata).urutan, UrutanEs::Terbaru);

    let newest_eksplisit = normalisasi(&PermintaanPencarian {
        q: Some("rust".to_owned()),
        sort: Some(Urutan::Terbaru),
        ..PermintaanPencarian::default()
    })
    .expect("sah");
    assert_eq!(bangun_kueri_es(&newest_eksplisit).urutan, UrutanEs::Terbaru);
}

#[test]
fn gagal_pencarian_kursus_jendela_halaman() {
    let galat = normalisasi(&PermintaanPencarian {
        page: Some(1_000),
        limit: Some(50),
        ..PermintaanPencarian::default()
    })
    .expect_err("jendela di luar 10.000 ditolak");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
    assert!(galat.pesan.contains("10.000"));

    // Tepat di batas 10.000 tetap sah.
    let normal = normalisasi(&PermintaanPencarian {
        page: Some(200),
        limit: Some(50),
        ..PermintaanPencarian::default()
    })
    .expect("di batas sah");
    assert_eq!(normal.offset() + normal.limit, 10_000);
}

#[test]
fn gagal_pencarian_kursus_kata_kepanjangan() {
    let galat = normalisasi(&PermintaanPencarian {
        q: Some("a".repeat(121)),
        ..PermintaanPencarian::default()
    })
    .expect_err("kata di atas 120 karakter ditolak");
    assert_eq!(galat.jenis, JenisGalat::TidakValid);
}

#[test]
fn sukses_pencarian_kursus_saringan_fallback() {
    let normal = normalisasi(&PermintaanPencarian {
        category_id: Some(9),
        free_only: true,
        difficulty: Some("advanced".to_owned()),
        language: Some("en".to_owned()),
        ..PermintaanPencarian::default()
    })
    .expect("sah");
    let saringan = saringan_fallback(&normal);
    assert_eq!(saringan.category_id, Some(9));
    assert!(saringan.free_only);
    assert_eq!(saringan.difficulty.as_deref(), Some("advanced"));
    assert_eq!(saringan.language.as_deref(), Some("en"));
    assert!(!saringan.populer);
}

#[test]
fn alur_pencarian_kursus_pemutus_terbuka() {
    let mut pemutus = Pemutus::baru();
    let t0 = 1_700_000_000_000;
    pemutus.catat_gagal(t0);
    pemutus.catat_gagal(t0);
    assert!(!pemutus.fallback_aktif(t0), "dua gagal belum membuka");
    pemutus.catat_gagal(t0);
    assert!(pemutus.fallback_aktif(t0));
    assert!(pemutus.fallback_aktif(t0 + DURASI_TERBUKA_MS - 1));
    assert!(!pemutus.fallback_aktif(t0 + DURASI_TERBUKA_MS));
}

#[test]
fn sukses_pencarian_kursus_pemutus_reset() {
    let mut pemutus = Pemutus::baru();
    for _ in 0..3 {
        pemutus.catat_gagal(1_000);
    }
    assert!(pemutus.fallback_aktif(1_000));
    pemutus.catat_sukses();
    assert_eq!(pemutus.gagal_beruntun, 0);
    assert_eq!(pemutus.terbuka_sampai_ms, 0);
    assert!(!pemutus.fallback_aktif(1_000));
}

#[test]
fn peringatan_pencarian_kursus_pemutus_jendela_berakhir() {
    // Setelah jendela lewat, hitungan lama tetap ada (perilaku lama) dan
    // satu kegagalan berikut membuka jendela baru.
    let mut pemutus = Pemutus {
        gagal_beruntun: 3,
        terbuka_sampai_ms: 31_000,
    };
    assert!(!pemutus.fallback_aktif(31_000));
    pemutus.catat_gagal(31_000);
    assert!(pemutus.fallback_aktif(31_000));
    assert_eq!(pemutus.terbuka_sampai_ms, 31_000 + DURASI_TERBUKA_MS);
}
