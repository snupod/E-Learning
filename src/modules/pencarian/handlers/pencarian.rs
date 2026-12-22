//! Handler pencarian: daftar kursus publik dan reindex admin.

use laravel::container::Inject;
use laravel::prelude::*;

use super::super::actions;
use super::super::domain::{PermintaanPencarian, Urutan};
use crate::adaptor::galat::ke_galat_framework;
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::penyimpan::Penyimpan;
use crate::modules::identitas::models::{Role, User};
use crate::modules::pengaturan::actions as pengaturan_actions;
use crate::modules::pengaturan::domain::audit::AuditMasuk;

/// Query pencarian lama: `q`, `categoryId`, `freeOnly`, `difficulty`,
/// `language`, `page`, `limit`, `sort`. Nama snake_case mengikuti
/// konvensi modul Rust; alias camelCase lama diterima juga.
#[laravel::query]
pub struct SaringanCari {
    #[validate(max_length(120))]
    pub q: Option<String>,
    #[serde(alias = "categoryId")]
    pub category_id: Option<u64>,
    #[serde(alias = "freeOnly")]
    pub free_only: Option<String>,
    #[validate(one_of(["beginner", "intermediate", "advanced"]))]
    pub difficulty: Option<String>,
    #[validate(one_of(["id", "en"]))]
    pub language: Option<String>,
    #[validate(min_value(1))]
    pub page: Option<u64>,
    #[validate(min_value(1), max_value(50))]
    pub limit: Option<u64>,
    #[validate(one_of(["newest", "popular"]))]
    pub sort: Option<String>,
}

/// `GET /search/courses` publik.
pub async fn index(
    penyimpan: Inject<dyn Penyimpan>,
    Query(saringan): Query<SaringanCari>,
) -> laravel::Result<Json<actions::HasilPencarian>> {
    let hasil = actions::cari_kursus(
        &PermintaanPencarian {
            q: saringan.q.clone(),
            category_id: saringan.category_id,
            free_only: saringan.free_only.as_deref() == Some("true"),
            difficulty: saringan.difficulty.clone(),
            language: saringan.language.clone(),
            page: saringan.page,
            limit: saringan.limit,
            sort: saringan.sort.as_deref().map(Urutan::dari_str),
        },
        &*penyimpan,
    )
    .await;
    Ok(Json(hasil.map_err(ke_galat_framework)?))
}

/// `POST /admin/search/reindex` (admin ditegakkan di handler).
/// Audit `search.reindex` dicatat seperti lama (fire-and-forget).
pub async fn reindex(Authenticated(me): Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    if me.role != Role::Admin {
        return Err(ke_galat_framework(Galat::baru(
            JenisGalat::TidakBerizin,
            "Khusus admin",
        )));
    }
    let jumlah = actions::reindex_penuh().await.map_err(ke_galat_framework)?;
    pengaturan_actions::catat_audit(
        AuditMasuk {
            aktor_id: me.id.to_string(),
            peran: me.role.sebagai_str().to_owned(),
            aksi: "search.reindex".to_owned(),
            tipe_target: "search".to_owned(),
            id_target: String::new(),
        },
        serde_json::json!({ "reindexed": jumlah }),
    )
    .await;
    Ok(Json(serde_json::json!({ "reindexed": jumlah })))
}
