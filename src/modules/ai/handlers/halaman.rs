//! Handler halaman Inertia modul ai: workspace chat + billing, tipis di
//! atas actions existing. Belum terdaftar — integrator mendaftarkan
//! `routes_halaman` ke grup web (lihat CATATAN/2026-12-16-web-pembayaran-ai.md).
//! Tamu lama (AI-Model guest chat) sengaja tidak dibuat halamannya.

use laravel::auth::Authenticate;
use laravel::inertia::{self, HttpResponse, Inertia, Page, props};
use laravel::prelude::*;
use laravel::routing::Router;
use laravel::session::Session;

use super::super::actions;
use super::super::models::Lampiran;
use super::hasil;
use super::sesi::{BuatSesi, PesanBaru};
use super::tagihan::CheckoutMasuk;
use crate::kernel::hasil::HasilProses;
use crate::modules::identitas::models::User;

#[laravel::query]
pub struct WorkspaceQuery {
    pub sesi: Option<u64>,
}

/// GET /ai — workspace: daftar sesi saya + sesi aktif (`?sesi=`) + usage ringkas.
pub async fn workspace(
    Authenticated(aktor): Authenticated<User>,
    Query(query): Query<WorkspaceQuery>,
) -> laravel::Result<Page> {
    let daftar = hasil(actions::daftar_sesi(aktor.id).await)?;
    let usage = hasil(actions::usage_pengguna(aktor.id).await)?;
    // Sesi tak dikenal/bukan milik: tampilkan daftar tanpa sesi aktif
    // (bukan halaman galat) agar tautan lama tetap bisa dibetulkan pengguna.
    let session = match query.sesi {
        Some(id) => match actions::ambil_sesi(aktor.id, id).await {
            HasilProses::Sukses(sesi) | HasilProses::DenganPeringatan { nilai: sesi, .. } => Some(sesi),
            HasilProses::Gagal(_) => None,
        },
        None => None,
    };
    Ok(inertia::render(
        "Ai/Workspace",
        props! {
            sessions => daftar.items,
            session,
            usage,
            sesiAktif => query.sesi,
        },
    ))
}

fn ke_ai(gagal: crate::kernel::galat::Galat, sesi: Option<u64>) -> Redirect {
    let tujuan = match sesi {
        Some(id) => format!("/ai?sesi={id}"),
        None => "/ai".to_owned(),
    };
    Redirect::to(tujuan).with("error", gagal.pesan)
}

/// POST /ai/sesi — buat sesi baru, redirect ke workspace sesi itu.
pub async fn buat_sesi_halaman(
    Authenticated(aktor): Authenticated<User>,
    Valid(form): Valid<BuatSesi>,
) -> laravel::Result<Redirect> {
    match actions::buat_sesi(
        aktor.id,
        actions::BuatSesiMasuk {
            tool: form.tool,
            title: form.title,
        },
    )
    .await
    {
        HasilProses::Sukses(sesi) | HasilProses::DenganPeringatan { nilai: sesi, .. } => {
            Ok(Redirect::to(format!("/ai?sesi={}", sesi.id)).with("success", "Sesi baru dibuat."))
        }
        HasilProses::Gagal(galat) => Ok(ke_ai(galat, None)),
    }
}

/// POST /ai/sesi/{id}/pesan — relay lewat actions; galat 503/402 dibaca
/// sebagai flash error (pesan domain sudah terbaca pengguna), bukan sukses.
pub async fn tambah_pesan_halaman(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(form): Valid<PesanBaru>,
) -> laravel::Result<Redirect> {
    let hasil_pesan = actions::tambah_pesan(
        aktor.id,
        id,
        actions::PesanMasuk {
            text: form.text,
            attachments: form
                .attachments
                .unwrap_or_default()
                .into_iter()
                .map(|l| Lampiran {
                    name: l.name,
                    size: l.size,
                })
                .collect(),
        },
    )
    .await;
    match hasil_pesan {
        HasilProses::Sukses(_) | HasilProses::DenganPeringatan { .. } => Ok(Redirect::to(format!("/ai?sesi={id}"))),
        HasilProses::Gagal(galat) => Ok(ke_ai(galat, Some(id))),
    }
}

/// DELETE /ai/sesi/{id} — hapus satu sesi (UI AI-Model mendukung).
pub async fn hapus_sesi_halaman(
    Authenticated(aktor): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Redirect> {
    match actions::hapus_sesi(aktor.id, id).await {
        HasilProses::Sukses(_) | HasilProses::DenganPeringatan { .. } => {
            Ok(Redirect::to("/ai").with("success", "Percakapan dihapus."))
        }
        HasilProses::Gagal(galat) => Ok(ke_ai(galat, None)),
    }
}

/// DELETE /ai/sesi — hapus semua sesi saya (UI AI-Model mendukung).
pub async fn hapus_semua_halaman(Authenticated(aktor): Authenticated<User>) -> laravel::Result<Redirect> {
    match actions::hapus_semua_sesi(aktor.id).await {
        HasilProses::Sukses(_) | HasilProses::DenganPeringatan { .. } => {
            Ok(Redirect::to("/ai").with("success", "Semua percakapan dihapus."))
        }
        HasilProses::Gagal(galat) => Ok(ke_ai(galat, None)),
    }
}

/// GET /ai/billing — usage + produk + riwayat order saya.
pub async fn billing(Authenticated(aktor): Authenticated<User>) -> laravel::Result<Page> {
    let usage = hasil(actions::usage_pengguna(aktor.id).await)?;
    let products = hasil(actions::daftar_produk().await)?;
    let orders = hasil(actions::orders_me(aktor.id).await)?;
    let items = orders
        .get("items")
        .cloned()
        .unwrap_or(serde_json::Value::Array(Vec::new()));
    Ok(inertia::render(
        "Ai/Tagihan",
        props! {
            usage,
            products,
            orders => items,
        },
    ))
}

/// POST /ai/billing/checkout — checkout via actions ai (→ pembayaran);
/// redirect_url Midtrans diteruskan sebagai inertia location, mode mock
/// kembali ke halaman tagihan dengan flash.
pub async fn checkout_halaman(
    Authenticated(aktor): Authenticated<User>,
    inertia: Inertia,
    session: Session,
    Valid(form): Valid<CheckoutMasuk>,
) -> laravel::Result<HttpResponse> {
    let hasil_checkout = actions::checkout(
        aktor.id,
        actions::CheckoutMasuk {
            product_id: form.product_id,
            amount: form.amount,
        },
    )
    .await;
    match hasil_checkout {
        HasilProses::Sukses(dto) | HasilProses::DenganPeringatan { nilai: dto, .. } => {
            match dto.redirect_url.filter(|u| !u.trim().is_empty()) {
                Some(url) => Ok(inertia.location(url)),
                None if dto.mock => {
                    session.flash(
                        "success",
                        format!(
                            "Pesanan mock {} dibuat. Selesaikan dari daftar pesanan bila mode dev.",
                            dto.order_id
                        ),
                    );
                    Ok(inertia.back())
                }
                None => {
                    session.flash("error", "Gateway pembayaran belum siap. Coba lagi nanti.");
                    Ok(inertia.back())
                }
            }
        }
        HasilProses::Gagal(galat) => {
            session.flash("error", galat.pesan);
            Ok(inertia.back())
        }
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct DevSettleHalaman {
    #[serde(rename = "orderId")]
    #[validate(required, min_length(4), max_length(120))]
    pub order_id: String,
}

/// POST /ai/billing/dev-settle — setel manual mock (paritas tombol dev AI-Model).
pub async fn dev_settle_halaman(
    Authenticated(aktor): Authenticated<User>,
    Valid(form): Valid<DevSettleHalaman>,
) -> laravel::Result<Redirect> {
    match actions::dev_settle(aktor.id, &form.order_id).await {
        HasilProses::Sukses(_) | HasilProses::DenganPeringatan { .. } => {
            Ok(Redirect::to("/ai/billing").with("success", "Pembayaran mock berhasil diterapkan."))
        }
        HasilProses::Gagal(galat) => Ok(Redirect::to("/ai/billing").with("error", galat.pesan)),
    }
}

/// Rute halaman Inertia ai. Integrator mendaftarkan fungsi ini ke grup web;
/// rute API existing tetap di `routes::routes` grup api.
pub fn routes_halaman(route: &mut Router) {
    route.middleware(Authenticate).group(|route| {
        route.get("/ai", workspace);
        route.post("/ai/sesi", buat_sesi_halaman);
        route.delete("/ai/sesi", hapus_semua_halaman);
        route.delete("/ai/sesi/{id}", hapus_sesi_halaman);
        route.post("/ai/sesi/{id}/pesan", tambah_pesan_halaman);
        route.get("/ai/billing", billing);
        route.post("/ai/billing/checkout", checkout_halaman);
        route.post("/ai/billing/dev-settle", dev_settle_halaman);
    });
}
