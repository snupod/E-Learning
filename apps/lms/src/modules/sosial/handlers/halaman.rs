//! Handler halaman Inertia mentor untuk tanya jawab dan ulasan: tipis atas
//! actions modul ini (status peserta dari actions publik modul dasar lewat
//! helper di `mod.rs`).

use laravel::auth::Authenticate;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::routing::Router;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, ThreadDiskusi};
use super::diskusi::ThreadDto;
use super::ulasan::UlasanDto;
use super::{pelaku, terdaftar};
use crate::adaptor::galat::ke_galat_framework;
use crate::http::middleware::{PeranMinimum, require_role};
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::Course;

#[derive(Serialize)]
pub struct BelumDto {
    pub id: u64,
    pub course_id: u64,
    pub course_title: String,
    pub lecture_id: Option<u64>,
    pub lecture_title: Option<String>,
    pub body: String,
    pub created_at: Timestamp,
    pub author_name: String,
    pub author_role: String,
}

#[laravel::query]
pub struct KueriTanyaJawab {
    pub course: Option<u64>,
}

fn threads_dto(items: &[ThreadDiskusi]) -> Vec<ThreadDto> {
    items.iter().map(ThreadDto::from).collect()
}

pub async fn tanya_jawab(user: Authenticated<User>, Query(query): Query<KueriTanyaJawab>) -> laravel::Result<Page> {
    let belum_hasil = actions::daftar_belum_dijawab(&pelaku(&user), 50)
        .await
        .map_err(ke_galat_framework)?;
    let belum: Vec<BelumDto> = belum_hasil
        .items
        .iter()
        .map(|q| BelumDto {
            id: q.thread.id,
            course_id: q.thread.course_id,
            course_title: q.course_title.clone(),
            lecture_id: q.thread.lecture_id,
            lecture_title: q.lecture_title.clone(),
            body: q.thread.body.clone(),
            created_at: q.thread.created_at,
            author_name: q.author_name.clone(),
            author_role: q.author_role.clone(),
        })
        .collect();
    let total_belum = belum_hasil.total;

    let mut threads: Vec<ThreadDto> = Vec::new();
    let mut course_title: Option<String> = None;
    if let Some(course_id) = query.course {
        course_title = Course::find(course_id).await?.map(|c| c.title);
        let hasil = actions::daftar_thread(&pelaku(&user), course_id, terdaftar(user.id, course_id).await?, 1, 50)
            .await
            .map_err(ke_galat_framework)?;
        threads = threads_dto(&hasil.items);
    }

    Ok(inertia::render(
        "Mentor/TanyaJawab",
        props! {
            belum,
            total_belum,
            threads,
            course_id => query.course,
            course_title,
        },
    ))
}

#[laravel::input]
#[validate(authenticated)]
pub struct BalasanMasuk {
    #[validate(required, min_length(2), max_length(2000))]
    pub body: String,
    #[serde(default)]
    pub parent_reply_id: Option<u64>,
}

pub async fn balas(
    user: Authenticated<User>,
    Params(thread_id): Params<u64>,
    Valid(input): Valid<BalasanMasuk>,
) -> laravel::Result<Redirect> {
    let course_id = match actions::kursus_dari_thread(thread_id).await {
        Ok(c) => c,
        Err(g) => return Ok(Redirect::back().with("error", g.pesan)),
    };
    let ok_terdaftar = terdaftar(user.id, course_id).await.unwrap_or(false);
    match actions::tambah_balasan(
        &pelaku(&user),
        thread_id,
        &input.body,
        input.parent_reply_id,
        ok_terdaftar,
    )
    .await
    {
        Ok(_) => Ok(Redirect::back().with("success", "Balasan terkirim.")),
        Err(g) => Ok(Redirect::back().with("error", g.pesan)),
    }
}

#[laravel::query]
pub struct KueriUlasan {
    pub page: Option<u64>,
}

pub async fn ulasan(user: Authenticated<User>, Query(query): Query<KueriUlasan>) -> laravel::Result<Page> {
    let hasil = actions::daftar_ulasan_mentor(&pelaku(&user), query.page.unwrap_or(1), 50)
        .await
        .map_err(ke_galat_framework)?;
    let ulasan: Vec<UlasanDto> = hasil.items.iter().map(UlasanDto::from).collect();
    let total = hasil.total;
    let page = hasil.page;
    Ok(inertia::render("Mentor/Ulasan", props! { ulasan, total, page }))
}

#[laravel::input]
#[validate(authenticated)]
pub struct BalasUlasanMasuk {
    #[validate(required, min_length(1), max_length(1000))]
    pub reply: String,
}

pub async fn balas_ulasan(
    user: Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<BalasUlasanMasuk>,
) -> laravel::Result<Redirect> {
    match actions::balas_ulasan(&pelaku(&user), id, &input.reply).await {
        Ok(_) => Ok(Redirect::back().with("success", "Balasan terkirim.")),
        Err(g) => Ok(Redirect::back().with("error", g.pesan)),
    }
}

/// Rute halaman mentor modul sosial (grup `web`, semua terautentikasi;
/// gerbang peran ditegakkan actions). Integrator mendaftarkan fungsi ini
/// di `src/routes/web.rs`.
pub fn routes_halaman(route: &mut Router) {
    route
        .middleware((Authenticate, require_role(PeranMinimum::Mentor)))
        .group(|route| {
            route.get("/mentor/tanya-jawab", tanya_jawab);
            route.post("/mentor/tanya-jawab/{thread}/balasan", balas);
            route.get("/mentor/ulasan", ulasan);
            route.post("/mentor/ulasan/{id}/balas", balas_ulasan);
        });
}
