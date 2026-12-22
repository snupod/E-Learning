use std::time::{Duration, Instant};

use app::modules::identitas::domain::akun::{
    BarisEkspor, buat_csv, normalisasi_pagiasi, pencarian_valid, peran_boleh_dibuat_admin, peran_valid,
};
use app::testing::performa::periksa;

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_identitas_admin_pengguna() {
    let baris: Vec<BarisEkspor> = (0..1_000)
        .map(|i| BarisEkspor {
            id: i,
            name: "Budi \"Bos\" Santoso",
            email: "budi@example.com",
            role: "mentor",
            is_active: i % 2 == 0,
            created_at: "2026-12-16T03:00:00Z",
        })
        .collect();
    let kata = "a".repeat(80);
    let mut panjang_csv = 0;
    let mulai = Instant::now();

    for _ in 0..100 {
        panjang_csv = buat_csv(&baris).len();
        assert_eq!(normalisasi_pagiasi(Some(0), Some(500)), (1, 100));
        assert!(peran_valid("mentor"));
        assert!(peran_boleh_dibuat_admin("student"));
        assert!(pencarian_valid(&kata));
    }
    assert!(panjang_csv > 0);

    periksa("identitas_admin_pengguna", Duration::from_secs(5), mulai.elapsed());
}
