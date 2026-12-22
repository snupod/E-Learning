use std::time::{Duration, Instant};

use app::modules::pengaturan::domain::halaman::{BarisHalaman, selesaikan};
use app::testing::performa::periksa;

fn baris(slug: &str, judul: &str, konten: &str) -> BarisHalaman {
    BarisHalaman {
        id: "7".to_owned(),
        slug: slug.to_owned(),
        judul: judul.to_owned(),
        konten: konten.to_owned(),
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pengaturan_halaman_ambil() {
    let isi_db = baris("privasi", "Privasi Versi DB", "<p>isi db</p>");
    let mulai = Instant::now();

    for _ in 0..10_000 {
        let tampil = selesaikan("privasi", Some(&isi_db)).expect("slug resmi");
        assert_eq!(tampil.judul, "Privasi Versi DB");
        let bawaan = selesaikan("tentang-kami", None).expect("slug resmi");
        assert!(!bawaan.konten.is_empty());
        assert!(selesaikan("promo", None).is_none());
    }

    periksa("pengaturan_halaman_ambil", Duration::from_secs(5), mulai.elapsed());
}
