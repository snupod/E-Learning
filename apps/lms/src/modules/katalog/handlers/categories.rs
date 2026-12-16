use laravel::prelude::*;
use laravel::validation::Sometimes;
use serde::Serialize;

use super::super::actions;
use super::super::models::Category;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct KategoriDto {
    id: u64,
    name: String,
    slug: String,
    description: String,
}

impl From<&Category> for KategoriDto {
    fn from(c: &Category) -> Self {
        KategoriDto {
            id: c.id,
            name: c.name.clone(),
            slug: c.slug.clone(),
            description: c.description.clone(),
        }
    }
}

pub async fn index() -> laravel::Result<Json<Vec<KategoriDto>>> {
    let categories = actions::daftar_kategori().await.map_err(ke_galat_framework)?;
    Ok(Json(categories.iter().map(KategoriDto::from).collect()))
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanKategori {
    #[validate(required, min_length(2), max_length(60))]
    pub name: String,
    #[serde(default)]
    #[validate(max_length(300))]
    pub description: Option<String>,
}

pub async fn store(
    _user: Authenticated<User>,
    Valid(input): Valid<SimpanKategori>,
) -> laravel::Result<Json<KategoriDto>> {
    let created = actions::buat_kategori(&input.name, input.description.as_deref())
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(KategoriDto::from(&created)))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahKategori {
    #[validate(min_length(2), max_length(60))]
    pub name: Sometimes<String>,
    #[validate(max_length(300))]
    pub description: Sometimes<String>,
}

pub async fn update(
    _user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UbahKategori>,
) -> laravel::Result<Json<KategoriDto>> {
    let updated = actions::ubah_kategori(
        id,
        input.name.present().map(String::as_str),
        input.description.present().map(String::as_str),
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(KategoriDto::from(&updated)))
}

pub async fn destroy(_user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    actions::hapus_kategori(id).await.map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}
