use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::modules::identitas::models::User;

pub struct HandleInertiaRequests;

/// Kontrak shared props untuk semua halaman Inertia (lihat `resources/js/types.ts`):
/// `name`, `auth.user` (DTO aman atau null), `flash` {success,error} dari sesi,
/// dan `status` (legacy pola expired-page: session `status`).
impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        // Guard sesi terdaftar di app.rs memakai model identitas; ambil dari sesi.
        let user: Option<User> = request.user().await?;

        // DTO dibangun manual: model User men-serialize google_subject, jadi
        // JANGAN pernah dump User utuh ke props. Hanya bidang aman untuk UI.
        let auth_user = user.map(|user| {
            json!({
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "role": user.role.sebagai_str(),
                "avatarUrl": if user.avatar_url.is_empty() {
                    None
                } else {
                    Some(user.avatar_url)
                },
            })
        });

        let session = request.session().ok();
        let flash_success = session.as_ref().and_then(|session| session.get::<String>("success"));
        let flash_error = session.as_ref().and_then(|session| session.get::<String>("error"));

        Ok(props! {
            name => laravel::config().app.name.clone(),
            auth => json!({ "user": auth_user }),
            flash => json!({ "success": flash_success, "error": flash_error }),
            status => session.and_then(|session| session.get::<String>("status")),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
