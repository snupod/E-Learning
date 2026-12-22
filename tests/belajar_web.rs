//! Feature test halaman web belajar (pola `tests/smoke_grup.rs`): tanpa
//! login dialihkan ke halaman masuk; login identitas membuka halaman
//! Inertia `Belajar/BelajarSaya` pada GET /belajar.

use std::sync::Arc;

use app::kernel::galat::Galat;
use app::kernel::kontrak::penyedia_transaksi::{DaftarTransaksiPeserta, PenyediaTransaksiPeserta, TransaksiPeserta};
use app::kernel::kontrak::penyimpan::MasaDepan;
use app::modules::belajar::models::Certificate;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::Course;
use app::modules::pembayaran::domain::nomor_invoice;
use app::modules::pembayaran::models::{Invoice, Payment};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

/// Tiruan kontrak transaksi peserta: satu transaksi tetap yang memuat
/// `user_id` pemanggil, dipasang lewat `app.swap_as` agar halaman belajar
/// diuji tanpa modul pembayaran nyata.
struct PenyediaTransaksiUji;

impl PenyediaTransaksiPeserta for PenyediaTransaksiUji {
    fn daftar_transaksi_peserta<'a>(&'a self, user_id: u64) -> MasaDepan<'a, Result<DaftarTransaksiPeserta, Galat>> {
        Box::pin(async move {
            let created_at: jiff::Timestamp = "2026-12-20T10:00:00Z".parse().expect("cap waktu uji valid");
            Ok(DaftarTransaksiPeserta {
                total: 1,
                items: vec![TransaksiPeserta {
                    id: 99,
                    order_id: format!("order-tiruan-{user_id}"),
                    course_id: 7,
                    course_title: Some("Kursus Tiruan".to_owned()),
                    gross_amount: 42_000,
                    status: "settlement".to_owned(),
                    created_at,
                    invoice_number: Some("INV-TIRUAN".to_owned()),
                }],
            })
        })
    }
}

#[laravel::test]
async fn belajar_web_tanpa_login_redirect_lalu_terautentikasi_inertia(app: Application) -> laravel::Result<()> {
    // Tanpa login: Authenticate mengalihkan ke halaman masuk.
    app.get("/belajar").await.assert_redirect();

    let user = create!(User::factory() { password: "password", is_active: true }).await?;

    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(&user);

    app.get("/belajar")
        .with_cookies_from(&login)
        .await
        .assert_inertia()
        .component("Belajar/BelajarSaya")
        .has("kursus")
        .has("sertifikat")
        .has("auth.user");

    Ok(())
}

#[laravel::test]
async fn belajar_web_sertifikat_tanpa_login_redirect(app: Application) {
    app.get("/sertifikat-saya").await.assert_redirect();
    app.get("/mentor/ulasan").await.assert_redirect();
}

#[laravel::test]
async fn admin_sertifikat_web_daftar_dan_guard(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let pemilik = create!(User::factory() { password: "password", is_active: true }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let kategori_id: Option<u64> = None;
    let kursus = create!(Course {
        title: "Kursus Sertifikat Uji",
        slug: format!("kursus-sertifikat-uji-{}", mentor.id),
        summary: "Ringkasan kursus sertifikat uji",
        description: "Deskripsi kursus sertifikat uji halaman admin.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: kategori_id,
        ..
    })
    .await?;
    create!(Certificate {
        code: "CERT-UJI-1",
        user_id: pemilik.id,
        course_id: kursus.id,
        mentor_id: mentor.id,
        issued_at: laravel::now(),
        ..
    })
    .await?;

    app.get("/admin/sertifikat")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Sertifikat")
        .has("daftar")
        .equals("daftar.total", 1)
        .first("daftar.items", |s| {
            s.equals("code", "CERT-UJI-1")
                .equals("holder_name", pemilik.name.clone())
                .equals("course_title", "Kursus Sertifikat Uji")
                .etc()
        })
        .etc();

    // Non-admin ditolak guard peran.
    app.get("/admin/sertifikat")
        .acting_as(&pemilik)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn sukses_pembayaran_invoice_tab_transaksi_kontrak_tiruan(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password", is_active: true }).await?;
    app.swap_as(Arc::new(PenyediaTransaksiUji) as Arc<dyn PenyediaTransaksiPeserta>);

    app.get("/belajar")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Belajar/BelajarSaya")
        .equals("transaksi.total", 1)
        .first("transaksi.items", |t| {
            t.equals("order_id", format!("order-tiruan-{}", user.id))
                .equals("course_title", "Kursus Tiruan")
                .equals("gross_amount", 42_000)
                .equals("status", "settlement")
                .equals("invoice_number", "INV-TIRUAN")
                .etc()
        })
        .etc();

    Ok(())
}

#[laravel::test]
async fn alur_pembayaran_invoice_tab_transaksi_dan_pdf_pemilik_admin(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let pemilik = create!(User::factory() { password: "password", is_active: true }).await?;
    let lain = create!(User::factory() { password: "password", is_active: true }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let kursus = create!(Course {
        title: "Kursus Transaksi Uji",
        slug: format!("kursus-transaksi-uji-{}", mentor.id),
        summary: "Ringkasan kursus transaksi uji",
        description: "Deskripsi kursus transaksi uji.",
        price: 120_000,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: None,
        ..
    })
    .await?;
    let order_id = format!("lms-{}-{}-1700000000000", kursus.id, pemilik.id);
    let pembayaran = create!(Payment {
        user_id: pemilik.id,
        course_id: kursus.id,
        mentor_id: mentor.id,
        order_id: order_id.clone(),
        gross_amount: 120_000,
        status: "settlement",
        settled_at: Some(laravel::now()),
        ..
    })
    .await?;
    create!(Invoice {
        order_id: order_id.clone(),
        number: nomor_invoice(&order_id),
        user_id: pemilik.id,
        buyer_name: pemilik.name.clone(),
        buyer_email: pemilik.email.clone(),
        item_title: kursus.title.clone(),
        amount: pembayaran.gross_amount,
        payment_type: "bank_transfer",
        paid_at: laravel::now(),
        email_retry_at: laravel::now(),
        ..
    })
    .await?;

    // Pemilik melihat transaksinya di tab Transaksi halaman /belajar.
    app.get("/belajar")
        .acting_as(&pemilik)
        .await
        .assert_inertia()
        .component("Belajar/BelajarSaya")
        .equals("transaksi.total", 1)
        .first("transaksi.items", |t| {
            t.equals("order_id", order_id.clone())
                .equals("course_title", "Kursus Transaksi Uji")
                .equals("gross_amount", 120_000)
                .equals("status", "settlement")
                .equals("invoice_number", nomor_invoice(&order_id))
                .etc()
        })
        .etc();

    // Pengguna lain tidak melihat transaksi pemilik.
    app.get("/belajar")
        .acting_as(&lain)
        .await
        .assert_inertia()
        .equals("transaksi.total", 0);

    // Invoice PDF: pemilik dan admin boleh, pengguna lain 404.
    let pdf = app
        .get(format!("/api/invoices/{order_id}/pdf"))
        .acting_as(&pemilik)
        .await;
    pdf.assert_ok().assert_header("content-type", "application/pdf");
    assert!(pdf.text().starts_with("%PDF"), "respons invoice harus PDF");

    app.get(format!("/api/invoices/{order_id}/pdf"))
        .acting_as(&admin)
        .await
        .assert_ok();

    app.get(format!("/api/invoices/{order_id}/pdf"))
        .acting_as(&lain)
        .await
        .assert_not_found();

    Ok(())
}
