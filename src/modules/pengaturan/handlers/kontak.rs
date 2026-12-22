//! Handler kontak publik: validasi bentuk lalu serahkan ke aksi kirim.

use laravel::prelude::*;
use serde_json::json;

use super::super::{actions, domain};
use super::hasil;

/// Masukan form kontak (padanan `createContactMessageSchema` lama).
#[laravel::input]
#[validate(anyone)]
pub struct KirimKontak {
    #[validate(required, min_length(2), max_length(160))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(254))]
    pub email: String,
    #[serde(default)]
    #[validate(max_length(160))]
    pub organization: Option<String>,
    #[validate(required, min_length(2), max_length(80))]
    pub topic: String,
    #[validate(required, min_length(10), max_length(1500))]
    pub message: String,
    #[validate(accepted)]
    pub consent: bool,
}

/// `POST /contact`: simpan lalu teruskan email best-effort; respons lama `{success:true}`.
pub async fn store(Valid(form): Valid<KirimKontak>) -> laravel::Result<Json<serde_json::Value>> {
    let masuk = domain::kontak::KontakMasuk {
        nama: form.name,
        email: form.email,
        organisasi: form.organization.unwrap_or_default(),
        topik: form.topic,
        pesan: form.message,
    };
    let _tersimpan: actions::KontakHasil = hasil(actions::kirim_kontak(&masuk).await)?;
    Ok(Json(json!({ "success": true })))
}
