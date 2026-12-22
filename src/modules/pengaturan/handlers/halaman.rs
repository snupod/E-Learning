//! Handler halaman: publik ambil satu slug; admin daftar dan simpan per slug.

use laravel::auth::{Authenticate, Authenticated};
use laravel::config::Env;
use laravel::http::middleware::Throttle;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::routing::Router;
use serde_json::json;

use super::super::actions;
use super::super::domain;
use super::audit::SaringanAuditQuery;
use super::hasil;
use super::kontak::KirimKontak;
use crate::http::middleware::{PeranMinimum, require_role};
use crate::kernel::hasil::HasilProses;
use crate::modules::identitas::models::{Role, User};

/// Masukan simpan halaman admin (padanan `upsertPageSchema` lama).
#[laravel::input]
#[validate(authenticated)]
pub struct SimpanHalaman {
    #[validate(required, max_length(160))]
    pub title: String,
    #[serde(default)]
    #[validate(max_length(200000))]
    pub content: String,
}

/// `GET /pages/{slug}` publik: DB bila ada dan terisi, selain itu bawaan.
pub async fn show(Params(slug): Params<String>) -> laravel::Result<Json<actions::HalamanDto>> {
    Ok(Json(hasil(actions::ambil_halaman(&slug).await)?))
}

/// `GET /admin/pages`: slug resmi digabung baris DB.
pub async fn admin_index(_aktor: Authenticated<User>) -> laravel::Result<Json<Vec<actions::HalamanDto>>> {
    Ok(Json(hasil(actions::daftar_halaman_admin().await)?))
}

/// `PATCH /admin/pages/{slug}`: simpan halaman; audit dicatat aksi (fire-and-forget)
/// dengan peran aktor dari model identitas.
pub async fn admin_update(
    Authenticated(aktor): Authenticated<User>,
    Params(slug): Params<String>,
    Valid(form): Valid<SimpanHalaman>,
) -> laravel::Result<Json<actions::HalamanDto>> {
    let hasil_simpan = actions::simpan_halaman(
        &slug,
        &form.title,
        &form.content,
        Some(aktor.id),
        aktor.role.sebagai_str(),
    )
    .await;
    Ok(Json(hasil(hasil_simpan)?))
}

// ---------------------------------------------------------------------------
// Halaman web (Inertia) — file ini rumahnya handlers/halaman pengaturan;
// fungsi web diberi sufiks agar tidak bentrok handler JSON di atas.
// Rute didaftarkan integrator lewat `routes_halaman` (belum terdaftar di sini).
// ---------------------------------------------------------------------------

/// Render halaman situs publik berdasarkan slug resmi.
async fn tampil_site(slug: &str) -> laravel::Result<Page> {
    let halaman = hasil(actions::ambil_halaman(slug).await)?;
    Ok(inertia::render("Public/SitePage", props! { halaman }))
}

/// GET /privasi — Kebijakan Privasi.
pub async fn privasi() -> laravel::Result<Page> {
    tampil_site("privasi").await
}

/// GET /ketentuan — Syarat dan Ketentuan.
pub async fn ketentuan() -> laravel::Result<Page> {
    tampil_site("ketentuan").await
}

/// GET /tentang-kami — halaman Tentang Kami.
pub async fn tentang_kami() -> laravel::Result<Page> {
    tampil_site("tentang-kami").await
}

/// GET /hubungi-kami — formulir kontak publik.
pub async fn tampil_kontak() -> Page {
    inertia::render("Public/Contact", props! {})
}

/// Batas throttle kontak web per menit dari `THROTTLE_CONTACT_LIMIT` (bawaan 3,
/// sama seperti routes.rs JSON; disalin karena fn routes.rs privat).
/// Dibaca saat registrasi rute: belum bisa lewat section config, pakai
/// `Env::from_process` (residu terdokumentasi di CATATAN config-section).
fn batas_kontak_web() -> u32 {
    Env::from_process()
        .get::<String>("THROTTLE_CONTACT_LIMIT")
        .and_then(|nilai| nilai.trim().parse::<u32>().ok())
        .filter(|batas| *batas > 0)
        .unwrap_or(3)
}

/// POST /hubungi-kami — simpan pesan lalu email best-effort (actions existing).
pub async fn kirim_kontak_web(Valid(form): Valid<KirimKontak>) -> laravel::Result<Redirect> {
    let masuk = domain::kontak::KontakMasuk {
        nama: form.name,
        email: form.email,
        organisasi: form.organization.unwrap_or_default(),
        topik: form.topic,
        pesan: form.message,
    };
    match hasil(actions::kirim_kontak(&masuk).await) {
        Ok(_) => Ok(Redirect::back().with(
            "success",
            "Pertanyaan Anda telah diterima. Tim kami akan segera menghubungi Anda.",
        )),
        Err(e) => Ok(Redirect::back().with("error", e.to_string())),
    }
}

/// GET /admin/audit-logs (admin) — daftar audit terfilter & terpaginasi.
pub async fn daftar_audit_web(
    Authenticated(user): Authenticated<User>,
    Query(saringan): Query<SaringanAuditQuery>,
) -> laravel::Result<Page> {
    if user.role != Role::Admin {
        return Err(laravel::abort_with(403, "Hanya admin yang dapat melakukan aksi ini"));
    }
    let proses = actions::daftar_audit(actions::SaringanAudit {
        page: saringan.page.map(u64::from),
        limit: saringan.limit.map(u64::from),
        aksi: saringan.action.clone(),
        tipe_target: saringan.target_type.clone(),
    })
    .await;
    let audit = hasil(proses)?;
    Ok(inertia::render(
        "Admin/Audit",
        props! {
            audit,
            filters => json!({ "action": saringan.action, "target_type": saringan.target_type }),
        },
    ))
}

/// GET /admin/halaman (admin) — daftar halaman situs untuk diedit.
pub async fn daftar_halaman_web(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    if user.role != Role::Admin {
        return Err(laravel::abort_with(403, "Hanya admin yang dapat melakukan aksi ini"));
    }
    let halaman = hasil(actions::daftar_halaman_admin().await)?;
    Ok(inertia::render("Admin/Halaman", props! { halaman }))
}

/// PATCH /admin/halaman/{slug} (admin) — simpan judul/isi halaman lalu kembali.
pub async fn simpan_halaman_web(
    Authenticated(aktor): Authenticated<User>,
    Params(slug): Params<String>,
    Valid(form): Valid<SimpanHalaman>,
) -> laravel::Result<Redirect> {
    if aktor.role != Role::Admin {
        return Err(laravel::abort_with(403, "Hanya admin yang dapat melakukan aksi ini"));
    }
    match actions::simpan_halaman(
        &slug,
        &form.title,
        &form.content,
        Some(aktor.id),
        aktor.role.sebagai_str(),
    )
    .await
    {
        HasilProses::Sukses(halaman) => {
            Ok(Redirect::to("/admin/halaman").with("success", format!("Halaman {} disimpan.", halaman.slug)))
        }
        HasilProses::DenganPeringatan { nilai, .. } => {
            Ok(Redirect::to("/admin/halaman").with("success", format!("Halaman {} disimpan.", nilai.slug)))
        }
        HasilProses::Gagal(galat) => Ok(Redirect::to("/admin/halaman").with("error", galat.to_string())),
    }
}

/// Rute halaman Inertia pengaturan untuk ditempel ke grup `web` oleh integrator.
pub fn routes_halaman(route: &mut Router) {
    route.get("/privasi", privasi);
    route.get("/ketentuan", ketentuan);
    route.get("/tentang-kami", tentang_kami);
    route.get("/hubungi-kami", tampil_kontak);
    route
        .post("/hubungi-kami", kirim_kontak_web)
        .middleware(Throttle::per_minute(batas_kontak_web()).bucket("pengaturan-halaman-kontak"));

    route
        .middleware((Authenticate, require_role(PeranMinimum::Admin)))
        .group(|route| {
            route.get("/admin/halaman", daftar_halaman_web);
            route.patch("/admin/halaman/{slug}", simpan_halaman_web);
            route.get("/admin/audit-logs", daftar_audit_web);
        });
}
