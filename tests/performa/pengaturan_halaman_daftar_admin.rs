use std::time::{Duration, Instant};

use app::modules::pengaturan::domain::halaman::{BarisHalaman, SLUG_RESMI, gabung_admin};
use app::testing::performa::periksa;

fn baris(slug: &str, judul: &str, konten: &str) -> BarisHalaman {
    BarisHalaman {
        id: format!("id-{slug}"),
        slug: slug.to_owned(),
        judul: judul.to_owned(),
        konten: konten.to_owned(),
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pengaturan_halaman_daftar_admin() {
    let tersimpan = [
        baris("privasi", "Privasi DB", "<p>privasi</p>"),
        baris("ketentuan", "Ketentuan DB", "<p>ketentuan</p>"),
        baris("tentang-kami", "Tentang DB", "<p>tentang</p>"),
    ];
    let mulai = Instant::now();

    for _ in 0..5_000 {
        let daftar = gabung_admin(&tersimpan);
        assert_eq!(daftar.len(), SLUG_RESMI.len());
        assert!(daftar.iter().all(|h| !h.konten.is_empty()));
    }

    periksa(
        "pengaturan_halaman_daftar_admin",
        Duration::from_secs(5),
        mulai.elapsed(),
    );
}
