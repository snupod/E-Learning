use std::time::{Duration, Instant};

use app::modules::pengaturan::domain::kontak::{KontakMasuk, escape_html, siapkan};
use app::testing::performa::periksa;

fn masuk() -> KontakMasuk {
    KontakMasuk {
        nama: "  Budi Santoso ".to_owned(),
        email: "Budi@Contoh.ID".to_owned(),
        organisasi: " RS Sehat ".to_owned(),
        topik: " Bantuan kursus ".to_owned(),
        pesan: " Halo, saya butuh bantuan belajar. ".repeat(40),
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pengaturan_kontak_kirim() {
    let contoh = masuk();
    let mulai = Instant::now();

    for _ in 0..10_000 {
        let siap = siapkan(&contoh).expect("masukan sah");
        assert_eq!(siap.email, "budi@contoh.id");
        assert!(escape_html(&siap.pesan).contains("Halo"));
    }

    periksa("pengaturan_kontak_kirim", Duration::from_secs(5), mulai.elapsed());
}
