use laravel::auth::policy;
use laravel::db::{self, Json};
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::modules::identitas::models::User;

/// Referensi tujuan notifikasi (dulu subdokumen `ref`).
/// `id` disimpan sebagai teks agar ikut bentuk lama (id numerik baru
/// ditulis pemanggil sebagai teks); `course_id` numerik.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, db::Json)]
pub struct RefNotifikasi {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default, rename = "courseId", skip_serializing_if = "Option::is_none")]
    pub course_id: Option<u64>,
}

/// Notifikasi satu pengguna. Kolom `type` memakai daftar jenis resmi
/// `domain::JenisNotifikasi` (teksnya disimpan di sini).
#[model]
pub struct Notification {
    pub id: u64,
    #[column("type")]
    #[default]
    pub notifikasi_type: String,
    pub title: String,
    #[default]
    pub body: String,
    #[column("ref")]
    #[serde(rename = "ref")]
    pub ref_: Option<Json<RefNotifikasi>>,
    pub read_at: Option<Timestamp>,
    pub user_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct NotificationPolicy;

#[policy]
impl NotificationPolicy {
    /// Notifikasi hanya milik penggunanya: baca/tandai/hapus oleh pemilik.
    pub fn view(user: &User, notification: &Notification) -> bool {
        user.id == notification.user_id
    }

    pub fn delete(user: &User, notification: &Notification) -> bool {
        user.id == notification.user_id
    }
}

#[factory(Notification)]
pub struct NotificationFactory;

impl NotificationFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Notification> {
        create!(Notification {
            title: fake.sentence(),
            user_id: fake.number(1..1000),
            ..
        })
    }
}
