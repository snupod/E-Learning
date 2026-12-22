use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::Sometimes;
use serde::Serialize;

use super::super::actions;
use super::super::domain::StatusArtikel;
use super::super::models::{Article, ArticlePolicy};
use super::pastikan_kepemilikan_artikel;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

#[derive(Serialize)]
pub struct ArtikelDto {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub excerpt: String,
    pub content: String,
    pub cover_url: Option<String>,
    pub status: String,
    pub published_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

fn dto(article: &Article, tanpa_isi: bool) -> ArtikelDto {
    ArtikelDto {
        id: article.id,
        title: article.title.clone(),
        slug: article.slug.clone(),
        excerpt: article.excerpt.clone(),
        content: if tanpa_isi {
            String::new()
        } else {
            article.content.clone()
        },
        cover_url: article.cover_url.clone(),
        status: article.status.clone(),
        published_at: article.published_at,
        created_at: article.created_at,
        updated_at: article.updated_at,
    }
}

#[laravel::query]
pub struct LimitQuery {
    pub limit: Option<u64>,
}

pub async fn index(Query(saringan): Query<LimitQuery>) -> laravel::Result<Json<Paginator<ArtikelDto>>> {
    let page = actions::daftar_artikel_publik(saringan.limit.unwrap_or(20))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(page.map(|a| dto(&a, true))))
}

pub async fn show(Params(slug): Params<String>) -> laravel::Result<Json<ArtikelDto>> {
    let article = actions::ambil_artikel_publik(&slug).await.map_err(ke_galat_framework)?;
    Ok(Json(dto(&article, false)))
}

pub async fn admin_index(
    _user: Authenticated<User>,
    Query(saringan): Query<LimitQuery>,
) -> laravel::Result<Json<Paginator<ArtikelDto>>> {
    let page = actions::daftar_artikel_admin(saringan.limit.unwrap_or(50))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(page.map(|a| dto(&a, false))))
}

pub async fn admin_show_slug(
    _user: Authenticated<User>,
    Params(slug): Params<String>,
) -> laravel::Result<Json<ArtikelDto>> {
    let article = actions::ambil_artikel_berdasarkan_slug(&slug)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(dto(&article, false)))
}

pub async fn admin_show(_user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<ArtikelDto>> {
    let article = actions::ambil_artikel(id).await.map_err(ke_galat_framework)?;
    Ok(Json(dto(&article, false)))
}

#[laravel::input]
#[validate(authenticated)]
pub struct SimpanArtikel {
    #[validate(required, min_length(3), max_length(160))]
    pub title: String,
    #[serde(default)]
    #[validate(max_length(300))]
    pub excerpt: Option<String>,
    #[validate(required, min_length(1), max_length(200000))]
    pub content: String,
    #[serde(default)]
    #[validate(max_length(500))]
    pub cover_url: Option<String>,
    #[serde(default)]
    #[validate(one_of(["draft", "published"]))]
    pub status: Option<String>,
}

pub async fn store(user: Authenticated<User>, Valid(input): Valid<SimpanArtikel>) -> laravel::Result<Json<ArtikelDto>> {
    let Authenticated(me) = user;
    let article = actions::buat_artikel(
        me.id,
        actions::ArtikelBaru {
            title: input.title,
            excerpt: input.excerpt.unwrap_or_default(),
            content: input.content,
            cover_url: input.cover_url,
            status: input
                .status
                .as_deref()
                .and_then(StatusArtikel::dari_str)
                .unwrap_or(StatusArtikel::Draft),
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(dto(&article, false)))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UbahArtikel {
    #[validate(min_length(3), max_length(160))]
    pub title: Sometimes<String>,
    #[validate(max_length(300))]
    pub excerpt: Sometimes<String>,
    #[validate(min_length(1), max_length(200000))]
    pub content: Sometimes<String>,
    #[validate(max_length(500))]
    pub cover_url: Sometimes<String>,
    #[validate(one_of(["draft", "published"]))]
    pub status: Sometimes<String>,
}

pub async fn update(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UbahArtikel>,
) -> laravel::Result<Json<ArtikelDto>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_artikel(&me, id, ArticlePolicy::update).await?;
    let article = actions::ubah_artikel(
        id,
        actions::ArtikelTambal {
            title: input.title.present().cloned(),
            excerpt: input.excerpt.present().cloned(),
            content: input.content.present().cloned(),
            cover_url: input.cover_url.present().cloned(),
            status: input.status.present().and_then(|s| StatusArtikel::dari_str(s)),
        },
    )
    .await
    .map_err(ke_galat_framework)?;
    Ok(Json(dto(&article, false)))
}

pub async fn destroy(user: Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Json<serde_json::Value>> {
    let Authenticated(me) = user;
    pastikan_kepemilikan_artikel(&me, id, ArticlePolicy::delete).await?;
    actions::hapus_artikel(id).await.map_err(ke_galat_framework)?;
    Ok(Json(serde_json::json!({ "success": true })))
}
