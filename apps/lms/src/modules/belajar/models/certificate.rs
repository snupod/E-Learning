use laravel::auth::policy;
use laravel::db::{self, Json};
use laravel::model::model;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::modules::identitas::models::User;

/// Snapshot render sertifikat: pekerja tidak mengambil ulang data kursus/peserta.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
pub struct MetaSertifikat {
    pub recipient_name: String,
    pub course_title: String,
    pub mentor_name: String,
    pub mentor_role: String,
    pub platform: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub template: Option<TemplateMeta>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
pub struct TemplateMeta {
    pub image_key: Option<String>,
    pub name_pos: Option<PosisiMeta>,
    pub code_pos: Option<PosisiMeta>,
    pub name_font_size: Option<f64>,
    pub code_font_size: Option<f64>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
pub struct PosisiMeta {
    pub x: f64,
    pub y: f64,
}

#[model]
pub struct Certificate {
    pub id: u64,
    pub code: String,
    pub user_id: u64,
    pub course_id: u64,
    pub mentor_id: u64,
    pub pdf_key: Option<String>,
    pub issued_at: Timestamp,
    #[default]
    pub platform: String,
    #[default]
    pub status: String,
    pub meta: Option<Json<MetaSertifikat>>,
    pub lease_until: Option<Timestamp>,
    #[default]
    pub attempts: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct CertificatePolicy;

#[policy]
impl CertificatePolicy {
    pub fn view(user: &User, certificate: &Certificate) -> bool {
        user.id == certificate.user_id || user.role.sebagai_str() == "admin"
    }
}
