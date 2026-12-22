//! Handler lintas modul tingkat aplikasi: dashboard admin menggabungkan
//! ringkasan dari beberapa modul. Bukan milik satu modul bisnis, jadi tinggal
//! di sini (lihat AGENTS.md: `src/http/handlers/` untuk handler), dan hanya
//! memanggil API publik tiap modul.

use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use serde_json::json;

use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::actions as identitas_actions;
use crate::modules::identitas::models::{Role, User};
use crate::modules::katalog::actions as katalog_actions;
use crate::modules::katalog::domain::StatusKursus;
use crate::modules::pembayaran::actions as pembayaran_actions;

/// GET /admin (admin) — ringkasan dashboard: jumlah kursus per status, total
/// pengguna/pendaftar, pendapatan lunas, grafik pendaftar, dan tabel kursus
/// terbit. Padanan tab Dashboard Admin lama.
pub async fn dashboard(Authenticated(me): Authenticated<User>) -> laravel::Result<Page> {
    if me.role != Role::Admin {
        return Err(laravel::abort_with(403, "Hanya admin yang dapat melakukan aksi ini"));
    }

    let total_pengguna = identitas_actions::daftar_pengguna(None, None, Some(1), Some(1))
        .await?
        .total;

    let mut kursus_per_status = serde_json::Map::new();
    let mut total_kursus = 0_u64;
    for status in StatusKursus::SEMUA {
        let halaman = katalog_actions::daftar_kursus_admin(&katalog_actions::SaringanKursusAdmin {
            status: Some(status),
            q: None,
            mentor_id: None,
            limit: 1,
        })
        .await
        .map_err(ke_galat_framework)?;
        total_kursus += halaman.total();
        kursus_per_status.insert(status.as_str().to_owned(), json!(halaman.total()));
    }

    let terbit = katalog_actions::daftar_kursus_admin(&katalog_actions::SaringanKursusAdmin {
        status: Some(StatusKursus::Published),
        q: None,
        mentor_id: None,
        limit: 50,
    })
    .await
    .map_err(ke_galat_framework)?;
    let daftar_terbit = terbit.items();
    let total_pendaftar: i64 = daftar_terbit.iter().map(|c| c.students_count).sum();

    let mut teratas: Vec<_> = daftar_terbit.iter().collect();
    teratas.sort_by(|a, b| b.students_count.cmp(&a.students_count).then(a.id.cmp(&b.id)));
    teratas.truncate(10);
    let pendaftar: Vec<serde_json::Value> = teratas
        .iter()
        .map(|c| json!({ "id": c.id, "title": c.title, "studentsCount": c.students_count }))
        .collect();

    // Pendapatan dari pembayaran lunas (maks 100 baris pertama, seperti lama).
    let pelaku = pembayaran_actions::Pelaku {
        user_id: me.id,
        admin: true,
        mentor: false,
    };
    let (pembayaran, _) = pembayaran_actions::daftar_pembayaran_admin(&pelaku, None, None, Some(1), Some(100))
        .await
        .map_err(ke_galat_framework)?;
    let pendapatan: i64 = pembayaran
        .iter()
        .filter(|p| matches!(p.payment.status.as_str(), "settlement" | "capture" | "success"))
        .map(|p| p.payment.gross_amount)
        .sum();

    let mentor_ids: Vec<u64> = daftar_terbit.iter().map(|c| c.mentor_id).collect();
    let nama_mentor = identitas_actions::nama_pengguna(&mentor_ids).await?;
    let kategori_ids: Vec<u64> = daftar_terbit.iter().filter_map(|c| c.category_id).collect();
    let nama_kategori: HashMap<u64, String> = katalog_actions::kategori_berdasarkan_id(&kategori_ids)
        .await
        .map_err(ke_galat_framework)?
        .into_iter()
        .map(|k| (k.id, k.name))
        .collect();

    let kursus: Vec<serde_json::Value> = daftar_terbit
        .iter()
        .map(|c| {
            json!({
                "id": c.id,
                "title": c.title,
                "slug": c.slug,
                "mentorName": nama_mentor.get(&c.mentor_id).cloned().unwrap_or_else(|| "Mentor".to_owned()),
                "categoryName": c.category_id.and_then(|id| nama_kategori.get(&id)).cloned().unwrap_or_else(|| "-".to_owned()),
                "price": c.price,
                "isFree": c.price == 0,
                "studentsCount": c.students_count,
                "status": c.status,
            })
        })
        .collect();

    Ok(inertia::render(
        "Admin/Dashboard",
        props! {
            stats => json!({
                "totalCourses": total_kursus,
                "courseByStatus": kursus_per_status,
                "totalUsers": total_pengguna,
                "totalStudents": total_pendaftar,
                "revenue": pendapatan,
            }),
            pendaftar,
            kursus,
        },
    ))
}
