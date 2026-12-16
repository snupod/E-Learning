use app::modules::pengaturan::domain::halaman::{BarisHalaman, SLUG_RESMI, gabung_admin};

fn baris(slug: &str, judul: &str, konten: &str) -> BarisHalaman {
    BarisHalaman {
        id: format!("id-{slug}"),
        slug: slug.to_owned(),
        judul: judul.to_owned(),
        konten: konten.to_owned(),
    }
}

#[test]
fn alur_pengaturan_halaman_daftar_admin() {
    let daftar = gabung_admin(&[baris("ketentuan", "Judul DB", "<p>db</p>")]);
    let slug: Vec<&str> = daftar.iter().map(|h| h.slug.as_str()).collect();
    assert_eq!(slug, SLUG_RESMI.to_vec());
    let ketentuan = &daftar[1];
    assert_eq!(ketentuan.judul, "Judul DB");
    assert_eq!(ketentuan.konten, "<p>db</p>");
}

#[test]
fn sukses_pengaturan_halaman_daftar_admin() {
    let daftar = gabung_admin(&[]);
    assert_eq!(daftar.len(), 3);
    for tampil in &daftar {
        assert_eq!(tampil.id, format!("default-{}", tampil.slug));
        assert!(!tampil.judul.is_empty());
        assert!(!tampil.konten.is_empty());
    }
}

#[test]
fn gagal_pengaturan_halaman_daftar_admin_slug_asing_dibuang() {
    let daftar = gabung_admin(&[baris("promo", "Promo", "<p>x</p>")]);
    assert_eq!(daftar.len(), 3);
    assert!(daftar.iter().all(|h| h.slug != "promo"));
}

#[test]
fn peringatan_pengaturan_halaman_daftar_admin_baris_kosong_fallback() {
    let daftar = gabung_admin(&[baris("privasi", "", "  ")]);
    let privasi = &daftar[0];
    assert_eq!(privasi.id, "id-privasi");
    assert_eq!(privasi.judul, "Kebijakan Privasi");
    assert!(privasi.konten.contains("Informasi yang Kami Kumpulkan"));
}
