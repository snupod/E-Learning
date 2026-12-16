//! Handler health publik: laporan cek agregat.

use laravel::prelude::*;

use super::super::actions;

/// `GET /health`: selalu 200 dengan laporan (komponen gagal = `degraded` di isi).
pub async fn index() -> laravel::Result<Json<actions::LaporanHealth>> {
    Ok(Json(actions::cek_health().await))
}
