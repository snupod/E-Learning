use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use super::super::actions::{self, SertifikatAdminItem, SertifikatDenganJudul, VerifikasiSertifikat};
use super::super::handlers::pelaku_admin;
use super::super::models::Certificate;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::Course;

#[derive(Serialize)]
pub struct SertifikatDto {
    pub id: u64,
    pub code: String,
    pub user_id: u64,
    pub course_id: u64,
    pub mentor_id: u64,
    pub pdf_key: Option<String>,
    pub status: String,
    pub issued_at: Timestamp,
    pub platform: String,
    pub course_title: Option<String>,
}

fn sertifikat_dto(cert: &Certificate, course_title: Option<String>) -> SertifikatDto {
    SertifikatDto {
        id: cert.id,
        code: cert.code.clone(),
        user_id: cert.user_id,
        course_id: cert.course_id,
        mentor_id: cert.mentor_id,
        pdf_key: cert.pdf_key.clone(),
        status: cert.status.clone(),
        issued_at: cert.issued_at,
        platform: cert.platform.clone(),
        course_title,
    }
}

#[derive(Serialize)]
pub struct SertifikatAdminDto {
    #[serde(flatten)]
    pub sertifikat: SertifikatDto,
    pub holder_name: Option<String>,
    pub holder_email: Option<String>,
}

fn sertifikat_admin_dto(item: &SertifikatAdminItem) -> SertifikatAdminDto {
    SertifikatAdminDto {
        sertifikat: sertifikat_dto(&item.certificate, item.course_title.clone()),
        holder_name: item.holder_name.clone(),
        holder_email: item.holder_email.clone(),
    }
}

#[derive(Serialize)]
pub struct DaftarSertifikatDto {
    pub items: Vec<SertifikatDto>,
    pub total: i64,
}

#[derive(Serialize)]
pub struct DaftarSertifikatAdminDto {
    pub items: Vec<SertifikatAdminDto>,
    pub total: i64,
    pub page: u64,
    pub limit: u64,
}

#[derive(Serialize)]
pub struct HolderDto {
    pub name: String,
    pub email: String,
}

#[derive(Serialize)]
pub struct CourseVerifDto {
    pub title: String,
    pub code: String,
}

#[derive(Serialize)]
pub struct VerifikasiDto {
    pub valid: bool,
    pub holder: Option<HolderDto>,
    pub course: Option<CourseVerifDto>,
    pub mentor: Option<String>,
    pub issued_at: Option<Timestamp>,
}

fn verifikasi_dto(v: &VerifikasiSertifikat) -> VerifikasiDto {
    let holder = match (&v.holder_name, &v.holder_email) {
        (Some(name), Some(email)) => Some(HolderDto {
            name: name.clone(),
            email: email.clone(),
        }),
        _ => None,
    };
    let course = match (&v.course_title, &v.code) {
        (Some(title), Some(code)) => Some(CourseVerifDto {
            title: title.clone(),
            code: code.clone(),
        }),
        _ => None,
    };
    VerifikasiDto {
        valid: v.valid,
        holder,
        course,
        mentor: v.mentor_name.clone(),
        issued_at: v.issued_at,
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct TerbitMasuk {
    #[validate(required, exists(Course::id))]
    pub course_id: u64,
}

#[laravel::query]
pub struct PaginasiSertifikat {
    #[validate(min_value(1))]
    pub page: Option<u64>,
    #[validate(min_value(1), max_value(100))]
    pub limit: Option<u64>,
}

#[laravel::query]
pub struct VerifSaringan {
    pub code: Option<String>,
}

pub async fn issue(
    user: Authenticated<User>,
    Valid(input): Valid<TerbitMasuk>,
) -> laravel::Result<Json<SertifikatDto>> {
    let Authenticated(me) = user;
    let cert = actions::terbitkan_sertifikat(me.id, input.course_id)
        .await
        .map_err(ke_galat_framework)?;
    let course_title = Course::find(cert.course_id).await?.map(|c| c.title);
    let item = SertifikatDenganJudul {
        course_title,
        certificate: cert,
    };
    Ok(Json(sertifikat_dto(&item.certificate, item.course_title)))
}

pub async fn mine(
    user: Authenticated<User>,
    Query(saringan): Query<PaginasiSertifikat>,
) -> laravel::Result<Json<DaftarSertifikatDto>> {
    let Authenticated(me) = user;
    let (rows, total) =
        actions::daftar_sertifikat_saya(me.id, saringan.page.unwrap_or(1), saringan.limit.unwrap_or(20))
            .await
            .map_err(ke_galat_framework)?;
    Ok(Json(DaftarSertifikatDto {
        items: rows
            .iter()
            .map(|r| sertifikat_dto(&r.certificate, r.course_title.clone()))
            .collect(),
        total,
    }))
}

pub async fn verify(Query(saringan): Query<VerifSaringan>) -> laravel::Result<Json<VerifikasiDto>> {
    let hasil = actions::verifikasi_kode(saringan.code.as_deref().unwrap_or(""))
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(verifikasi_dto(&hasil)))
}

pub async fn admin_all(
    user: Authenticated<User>,
    Query(saringan): Query<PaginasiSertifikat>,
) -> laravel::Result<Json<DaftarSertifikatAdminDto>> {
    let Authenticated(me) = user;
    let page = saringan.page.unwrap_or(1).clamp(1, 500);
    let limit = saringan.limit.unwrap_or(50).clamp(1, 100);
    let (rows, total) = actions::daftar_semua_sertifikat(&pelaku_admin(&me), page, limit)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Json(DaftarSertifikatAdminDto {
        items: rows.iter().map(sertifikat_admin_dto).collect(),
        total,
        page,
        limit,
    }))
}

/// GET /admin/sertifikat (admin) — halaman Inertia semua sertifikat dengan pemilik.
pub async fn tampil_admin_sertifikat(
    user: Authenticated<User>,
    Query(saringan): Query<PaginasiSertifikat>,
) -> laravel::Result<Page> {
    let Authenticated(me) = user;
    let page = saringan.page.unwrap_or(1).clamp(1, 500);
    let limit = saringan.limit.unwrap_or(50).clamp(1, 100);
    let (rows, total) = actions::daftar_semua_sertifikat(&pelaku_admin(&me), page, limit)
        .await
        .map_err(ke_galat_framework)?;
    let daftar = DaftarSertifikatAdminDto {
        items: rows.iter().map(sertifikat_admin_dto).collect(),
        total,
        page,
        limit,
    };
    Ok(inertia::render("Admin/Sertifikat", props! { daftar }))
}
