use std::collections::HashSet;

use app::modules::katalog::domain::{slug_unik, slugify};

#[test]
fn alur_katalog_slug() {
    let basis = slugify("Belajar Rust dari Nol!");
    assert_eq!(basis, "belajar-rust-dari-nol");
    let terpakai: HashSet<String> = HashSet::from([basis.clone()]);
    assert_eq!(slug_unik(&basis, |c| terpakai.contains(c)), "belajar-rust-dari-nol-2");
}

#[test]
fn sukses_katalog_slug_aksen_dan_tanda_baca() {
    assert_eq!(slugify("Café Résumé — Atomik"), "cafe-resume-atomik");
    assert_eq!(slugify("  Rust   &  MariaDB  "), "rust-mariadb");
    assert_eq!(slugify("Ünïcödé œuvre"), "unicode-oeuvre");
}

#[test]
fn sukses_katalog_slug_dedup_numerik() {
    let terpakai: HashSet<String> = HashSet::from(["kursus".to_owned(), "kursus-2".to_owned()]);
    assert_eq!(slug_unik("kursus", |c| terpakai.contains(c)), "kursus-3");
}

#[test]
fn gagal_katalog_slug_basis_kosong() {
    assert_eq!(slugify("!!! ---"), "");
    assert_eq!(slugify(""), "");
}

#[test]
fn peringatan_katalog_slug_tanpa_peringatan() {
    assert_eq!(slug_unik("baru", |_| false), "baru");
}
