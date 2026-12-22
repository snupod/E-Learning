//! Halaman web katalog publik: daftar kursus terbit hasil pencarian.
//! Handler tipis — pencarian lewat `actions::cari_kursus` modul ini,
//! kategori lewat API publik katalog (modul lebih dasar).

use laravel::container::Inject;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::routing::Router;
use serde::Serialize;
use serde_json::json;

use super::pencarian::SaringanCari;
use crate::adaptor::galat::ke_galat_framework;
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::katalog::actions as katalog;

/// Satu kategori untuk saringan di halaman katalog.
#[derive(Serialize)]
pub struct KategoriHalaman {
    pub id: u64,
    pub name: String,
    pub slug: String,
    pub description: String,
}

/// `GET /courses` — halaman katalog publik (komponen `Public/Catalog`).
pub async fn index(penyimpan: Inject<dyn Penyimpan>, Query(saringan): Query<SaringanCari>) -> laravel::Result<Page> {
    let hasil = super::super::actions::cari_kursus(
        &super::super::domain::PermintaanPencarian {
            q: saringan.q.clone(),
            category_id: saringan.category_id,
            free_only: saringan.free_only.as_deref() == Some("true"),
            difficulty: saringan.difficulty.clone(),
            language: saringan.language.clone(),
            page: saringan.page,
            limit: saringan.limit,
            sort: saringan.sort.as_deref().map(super::super::domain::Urutan::dari_str),
        },
        &*penyimpan,
    )
    .await;

    // Galat pencarian tidak boleh menjadi halaman 500: katalog tetap tampil
    // dengan keadaan kosong + pesan galat inline dan tombol "Coba lagi".
    let (hasil, galat) = match hasil {
        Ok(h) => (h, None),
        Err(_) => (
            super::super::actions::HasilPencarian {
                items: Vec::new(),
                total: 0,
                page: saringan.page.unwrap_or(super::super::domain::HALAMAN_AWAL).max(1),
                limit: saringan
                    .limit
                    .unwrap_or(super::super::domain::BATAS_AWAL)
                    .clamp(1, super::super::domain::BATAS_MAKS),
                facets: super::super::actions::FasetHasil {
                    kategori: Vec::new(),
                    free: 0,
                },
                source: "sql",
            },
            Some("Katalog belum dapat dimuat.".to_owned()),
        ),
    };

    let kategori = katalog::daftar_kategori().await.map_err(ke_galat_framework)?;
    let kategoris: Vec<KategoriHalaman> = kategori
        .iter()
        .map(|k| KategoriHalaman {
            id: k.id,
            name: k.name.clone(),
            slug: k.slug.clone(),
            description: k.description.clone(),
        })
        .collect();

    let filters = json!({
        "q": saringan.q.clone().unwrap_or_default(),
        "categoryId": saringan.category_id,
        "freeOnly": saringan.free_only.as_deref() == Some("true"),
        "difficulty": saringan.difficulty.clone(),
        "language": saringan.language.clone(),
        "sort": saringan.sort.clone().unwrap_or_else(|| "newest".to_owned()),
        "page": hasil.page,
        "limit": hasil.limit,
    });

    Ok(inertia::render(
        "Public/Catalog",
        props! {
            "courses" => hasil.items.clone(),
            total => hasil.total,
            page => hasil.page,
            limit => hasil.limit,
            source => hasil.source,
            facets => hasil.facets.clone(),
            filters,
            "categories" => kategoris,
            galat,
        },
    ))
}

/// Rute halaman web modul pencarian. Didaftarkan integrator ke grup `web`
/// (biasanya sebelum rute katalog lain; `/courses` hanya di sini).
pub fn routes_halaman(route: &mut Router) {
    route.get("/courses", index);
}
