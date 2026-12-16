//! Handler audit: daftar catatan untuk admin.

use laravel::auth::Authenticated;
use laravel::prelude::*;

use super::super::actions;
use super::hasil;
use crate::modules::identitas::models::User;

/// Saringan query daftar audit (padanan `auditListQuerySchema` lama).
#[laravel::query]
pub struct SaringanAuditQuery {
    pub page: Option<u32>,
    pub limit: Option<u32>,
    pub action: Option<String>,
    pub target_type: Option<String>,
}

/// `GET /admin/audit-logs`: terbaru dulu, terfilter dan terpaginasi.
pub async fn admin_index(
    _aktor: Authenticated<User>,
    Query(saringan): Query<SaringanAuditQuery>,
) -> laravel::Result<Json<actions::DaftarAudit>> {
    let proses = actions::daftar_audit(actions::SaringanAudit {
        page: saringan.page.map(u64::from),
        limit: saringan.limit.map(u64::from),
        aksi: saringan.action,
        tipe_target: saringan.target_type,
    })
    .await;
    Ok(Json(hasil(proses)?))
}
