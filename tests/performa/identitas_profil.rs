use std::time::{Duration, Instant};

use app::modules::identitas::domain::akun::{avatar_valid, bio_valid, boleh_ganti_sandi, nama_valid, sandi_valid};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_profil() {
    let avatar_url = "https://cdn.example.com/avatar/budi.png";
    let avatar_key = "avatar/3f9c1e2b-44aa-4d1c-9f0e-123456789abc.png";
    let bio = "a".repeat(400);
    let mulai = Instant::now();

    for _ in 0..100_000 {
        assert!(avatar_valid(avatar_url));
        assert!(avatar_valid(avatar_key));
        assert!(!avatar_valid("bukan url"));
        assert!(bio_valid(&bio));
        assert!(nama_valid("Budi Santoso"));
        assert!(sandi_valid("rahasia123"));
        assert!(boleh_ganti_sandi(true, true));
        assert!(!boleh_ganti_sandi(true, false));
    }

    periksa("identitas_profil", Duration::from_secs(5), mulai.elapsed());
}
