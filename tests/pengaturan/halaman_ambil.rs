use app::modules::pengaturan::domain::halaman::{BarisHalaman, bawaan, selesaikan, slug_resmi};

fn baris(slug: &str, judul: &str, konten: &str) -> BarisHalaman {
    BarisHalaman {
        id: "7".to_owned(),
        slug: slug.to_owned(),
        judul: judul.to_owned(),
        konten: konten.to_owned(),
    }
}

#[test]
fn alur_pengaturan_halaman_ambil() {
    let tampil =
        selesaikan("privasi", Some(&baris("privasi", "Privasi Versi DB", "<p>isi db</p>"))).expect("slug resmi");
    assert_eq!(tampil.id, "7");
    assert_eq!(tampil.slug, "privasi");
    assert_eq!(tampil.judul, "Privasi Versi DB");
    assert_eq!(tampil.konten, "<p>isi db</p>");
}

#[test]
fn sukses_pengaturan_halaman_ambil() {
    let tampil = selesaikan("tentang-kami", None).expect("slug resmi");
    let bawaan = bawaan("tentang-kami").expect("bawaan ada");
    assert_eq!(tampil.id, "default-tentang-kami");
    assert_eq!(tampil.judul, bawaan.judul);
    assert_eq!(tampil.konten, bawaan.konten.trim());
}

#[test]
fn gagal_pengaturan_halaman_ambil_slug_tak_resmi() {
    assert!(!slug_resmi("promo"));
    assert!(selesaikan("promo", None).is_none());
    assert!(selesaikan("", Some(&baris("", "x", "y"))).is_none());
}

#[test]
fn peringatan_pengaturan_halaman_ambil_baris_kosong_fallback() {
    let tampil = selesaikan("ketentuan", Some(&baris("ketentuan", "   ", ""))).expect("slug resmi");
    let bawaan = bawaan("ketentuan").expect("bawaan ada");
    assert_eq!(tampil.id, "7", "id tetap baris DB");
    assert_eq!(tampil.judul, bawaan.judul);
    assert_eq!(tampil.konten, bawaan.konten.trim());
}
