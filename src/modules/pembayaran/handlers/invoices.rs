use laravel::prelude::*;

use super::super::actions;
use super::pelaku;
use crate::adaptor::galat::ke_galat_framework;
use crate::modules::identitas::models::User;

/// GET /invoices/{order_id}/pdf (pemilik/admin).
pub async fn pdf(user: Authenticated<User>, Params(order_id): Params<String>) -> laravel::Result<Response> {
    let Authenticated(me) = user;
    let admin = pelaku(&me).admin;
    let (nama, bytes) = actions::pdf_invoice(&order_id, me.id, admin)
        .await
        .map_err(ke_galat_framework)?;
    Ok(Response::new(bytes)
        .with_header("content-type", "application/pdf")
        .with_header("content-disposition", format!("attachment; filename=\"{nama}\"")))
}
