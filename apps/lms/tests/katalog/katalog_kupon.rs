use jiff::Timestamp;

use app::modules::katalog::domain::{
    FaktaKupon, JenisDiskon, hitung_potongan, normalisasi_kode, periksa_pembuatan_kupon, validasi_kupon,
};

fn ts(teks: &str) -> Timestamp {
    teks.parse().unwrap()
}

fn fakta(jenis: JenisDiskon, nilai: i64) -> FaktaKupon {
    FaktaKupon {
        aktif: true,
        valid_until: None,
        max_uses: 0,
        used_count: 0,
        jenis,
        nilai,
    }
}

#[test]
fn alur_katalog_kupon() {
    let kode = normalisasi_kode(" hemat50 ");
    assert_eq!(kode, "HEMAT50");
    let hasil = validasi_kupon(
        &fakta(JenisDiskon::Percent, 50),
        ts("2026-12-16T00:00:00Z"),
        100_000,
        true,
    )
    .unwrap();
    assert_eq!(hasil.potongan, 50_000);
    assert_eq!(hasil.harga_akhir, 50_000);
}

#[test]
fn sukses_katalog_kupon_persen_dibulatkan() {
    assert_eq!(hitung_potongan(JenisDiskon::Percent, 10, 15_555), 1556);
    assert_eq!(hitung_potongan(JenisDiskon::Percent, 33, 1000), 330);
}

#[test]
fn sukses_katalog_kupon_fixed_dijepit_harga() {
    assert_eq!(hitung_potongan(JenisDiskon::Fixed, 999_999, 10_000), 10_000);
    assert_eq!(hitung_potongan(JenisDiskon::Fixed, 500, 0), 0);
}

#[test]
fn gagal_katalog_kupon_kedaluwarsa() {
    let mut f = fakta(JenisDiskon::Fixed, 1000);
    f.valid_until = Some(ts("2026-01-01T00:00:00Z"));
    let err = validasi_kupon(&f, ts("2026-12-16T00:00:00Z"), 10_000, true).unwrap_err();
    assert_eq!(err.pesan, "Kupon sudah kedaluwarsa");
}

#[test]
fn gagal_katalog_kupon_kuota_habis() {
    let mut f = fakta(JenisDiskon::Fixed, 1000);
    f.max_uses = 5;
    f.used_count = 5;
    let err = validasi_kupon(&f, ts("2026-12-16T00:00:00Z"), 10_000, true).unwrap_err();
    assert_eq!(err.pesan, "Kuota pemakaian kupon sudah habis");
}

#[test]
fn gagal_katalog_kupon_nonaktif_dan_tidak_berlaku() {
    let mut f = fakta(JenisDiskon::Fixed, 1000);
    f.aktif = false;
    let err = validasi_kupon(&f, ts("2026-12-16T00:00:00Z"), 10_000, true).unwrap_err();
    assert_eq!(err.pesan, "Kupon tidak valid atau sudah nonaktif");
    let err = validasi_kupon(
        &fakta(JenisDiskon::Fixed, 1000),
        ts("2026-12-16T00:00:00Z"),
        10_000,
        false,
    )
    .unwrap_err();
    assert_eq!(err.pesan, "Kupon ini tidak berlaku untuk kursus yang dipilih");
}

#[test]
fn gagal_katalog_kupon_pembuatan_persen_melebihi_batas() {
    assert!(periksa_pembuatan_kupon(JenisDiskon::Percent, 91).is_err());
    assert!(periksa_pembuatan_kupon(JenisDiskon::Percent, 90).is_ok());
    assert!(periksa_pembuatan_kupon(JenisDiskon::Fixed, 0).is_err());
}

#[test]
fn peringatan_katalog_kupon_tanpa_peringatan() {
    let hasil = validasi_kupon(&fakta(JenisDiskon::Percent, 50), ts("2026-12-16T00:00:00Z"), 0, true).unwrap();
    assert_eq!(hasil.potongan, 0);
    assert_eq!(hasil.harga_akhir, 0);
}
