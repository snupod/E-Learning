use std::time::{Duration, Instant};

use app::modules::identitas::domain::google::{
    KeputusanGoogle, KonteksAkunGoogle, ModeGoogle, ProfilGoogle, nama_kandidat, nilai,
};
use app::testing::performa::periksa;

fn profil() -> ProfilGoogle {
    ProfilGoogle {
        subject: "sub-performa".to_owned(),
        email: "budi@example.com".to_owned(),
        email_verified: true,
        name: Some("Budi".to_owned()),
        nonce_cocok: true,
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_google() {
    let profil = profil();
    let tertaut = KonteksAkunGoogle {
        tertaut_subject: Some(true),
        akun_email: None,
    };
    let email_lokal = KonteksAkunGoogle {
        tertaut_subject: None,
        akun_email: Some((true, None)),
    };
    let mulai = Instant::now();

    for i in 0..100_000u32 {
        match i % 4 {
            0 => assert_eq!(
                nilai(ModeGoogle::Masuk, &profil, &tertaut),
                KeputusanGoogle::MasukPenggunaAda
            ),
            1 => assert_eq!(
                nilai(ModeGoogle::Daftar, &profil, &KonteksAkunGoogle::default()),
                KeputusanGoogle::BuatAkunBaru
            ),
            2 => assert_eq!(
                nilai(ModeGoogle::Masuk, &profil, &email_lokal),
                KeputusanGoogle::TautkanMelaluiChallenge
            ),
            _ => assert_eq!(nama_kandidat(Some("Budi"), "budi@example.com"), "Budi"),
        }
    }

    periksa("identitas_google", Duration::from_secs(5), mulai.elapsed());
}
