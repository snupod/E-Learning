use std::time::{Duration, Instant};

use app::modules::pengaturan::domain::audit::{AuditMasuk, siapkan, validasi};
use app::testing::performa::periksa;

fn masuk(aktor: &str) -> AuditMasuk {
    AuditMasuk {
        aktor_id: aktor.to_owned(),
        peran: " admin ".to_owned(),
        aksi: " page.upsert ".to_owned(),
        tipe_target: " page ".to_owned(),
        id_target: " privasi ".to_owned(),
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_pengaturan_audit_catat() {
    let contoh = masuk("42");
    let mulai = Instant::now();

    for _ in 0..100_000 {
        let siap = siapkan(&contoh);
        assert_eq!(siap.aktor_id, Some(42));
        assert_eq!(siap.aksi, "page.upsert");
        assert!(validasi(&contoh).is_ok());
    }

    periksa("pengaturan_audit_catat", Duration::from_secs(5), mulai.elapsed());
}
