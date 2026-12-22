use std::time::{Duration, Instant};

use app::modules::ai::domain::konsumsi::{
    KeadaanKonsumsi, KeputusanKonsumsi, alasan_blokir, bisa_pakai, perlu_kompensasi, putuskan,
};
use app::testing::performa::periksa;

fn keadaan(pro: bool, terpakai: u64, saldo: i64) -> KeadaanKonsumsi {
    KeadaanKonsumsi {
        pro_aktif: pro,
        terpakai_hari_ini: terpakai,
        batas_harian: 20,
        saldo_mikro: saldo,
    }
}

#[test]
#[ignore = "suite performa dijalankan terpisah (release)"]
fn performa_ai_konsumsi() {
    let pro = keadaan(true, 99, 0);
    let gratis = keadaan(false, 0, 0);
    let debit = keadaan(false, 20, 5_000_000);
    let kurang = keadaan(false, 20, 999_999);
    let habis = keadaan(false, 20, 0);
    let mulai = Instant::now();

    for i in 0..1_000_000u32 {
        let i = std::hint::black_box(i);
        let biaya = std::hint::black_box(1_000_000i64);
        match i % 5 {
            0 => assert_eq!(putuskan(&pro, biaya), KeputusanKonsumsi::Pro),
            1 => assert_eq!(putuskan(&gratis, biaya), KeputusanKonsumsi::KuotaGratis),
            2 => assert_eq!(putuskan(&debit, biaya), KeputusanKonsumsi::DebitSaldo),
            3 => assert_eq!(putuskan(&kurang, biaya), KeputusanKonsumsi::SaldoKurang),
            _ => assert_eq!(putuskan(&habis, biaya), KeputusanKonsumsi::KuotaHabis),
        }
        assert!(bisa_pakai(&pro));
        assert_eq!(alasan_blokir(&habis), Some("insufficient_balance"));
        assert!(!perlu_kompensasi(0));
    }

    periksa("ai_konsumsi", Duration::from_secs(5), mulai.elapsed());
}
