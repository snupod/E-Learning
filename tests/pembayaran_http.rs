//! Feature test HTTP JSON API modul pembayaran mode mock (server key
//! Midtrans kosong di `.env` test sehingga tidak ada panggilan jaringan):
//! checkout kursus + kupon, webhook tanda tangan salah ditolak 403,
//! dev-settle, ledger, invoice + PDF, payout admin. Webhook bertanda
//! tangan VALID ter-cover HTTP oleh test terakhir: server key di-inject
//! lewat `with_envs` builder aplikasi dan dibaca actions dari section
//! config `Pembayaran` (lihat CATATAN/2026-12-16-config-section.md).
//! Peran dibuat eksplisit lewat factory.

use app::modules::belajar::models::Enrollment;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Coupon, Course};
use app::modules::pembayaran::domain::{nomor_invoice, tanda_tangan_untuk};
use app::modules::pembayaran::models::{EarningsLedger, Invoice, Payment, Payout};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::{mail, queue};

const SERVER_KEY_UJI: &str = "kunci-server-webhook-uji";

/// Aplikasi test dengan server key Midtrans dari `with_envs`: actions
/// pembayaran membaca section config `Pembayaran`, jadi override builder
/// ini yang dipakai verifikasi webhook (bukan process env).
fn aplikasi_webhook_valid() -> Application {
    app::testing::configure()
        .with_envs([("MIDTRANS_SERVER_KEY", SERVER_KEY_UJI), ("MIDTRANS_IS_SANDBOX", "true")])
        .create()
}

async fn masuk(app: &Application, user: &User) -> laravel::testing::TestResponse {
    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(user);
    login
}

#[laravel::test]
async fn alur_pembayaran_checkout_kupon_devsettle_ledger_invoice_pdf_payout(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let login_siswa = masuk(&app, &siswa).await;
    let login_admin = masuk(&app, &admin).await;

    let course = create!(Course {
        title: "Kursus HTTP Berbayar",
        slug: format!("http-pembayaran-{}", mentor.id),
        summary: "Ringkasan uji HTTP",
        description: "Deskripsi uji HTTP yang cukup panjang",
        price: 100_000,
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
    let kupon = create!(Coupon {
        code: "HEMAT25".to_owned(),
        discount_type: "fixed".to_owned(),
        discount_value: 25_000,
        max_uses: 10,
        used_count: 0,
        valid_until: None,
        is_active: true,
        mentor_id: mentor.id,
        ..
    })
    .await?;

    // Checkout kursus berbayar + kupon (mock, tanpa jaringan).
    let checkout = app
        .post("/api/payments/create")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course.id, "coupon_code": "HEMAT25" }))
        .await;
    checkout
        .assert_ok()
        .assert_json_path("mock", true)
        .assert_json_path("settled", false)
        .assert_json_path("gross_amount", 75_000)
        .assert_json_path("discount_amount", 25_000);
    let order_id = checkout.json()["order_id"]
        .as_str()
        .expect("checkout wajib membawa order_id")
        .to_owned();

    // Webhook tanda tangan salah -> 403; order tetap pending.
    app.post("/api/payments/webhook")
        .json(json!({
            "order_id": order_id,
            "status_code": "200",
            "gross_amount": "75000.00",
            "signature_key": "tandasalah-tandasalah-tandasalah",
            "transaction_status": "settlement",
        }))
        .await
        .assert_forbidden()
        .assert_see("Signature webhook tidak valid");
    let payment = Payment::first_where(Payment::order_id.eq(order_id.clone()))
        .await?
        .expect("payment checkout harus tersimpan");
    assert_eq!(payment.status, "pending", "webhook salah tidak boleh melunasi");

    // Dev-settle (mock) -> settlement + fulfillment.
    let settle = app
        .post("/api/payments/dev-settle")
        .with_cookies_from(&login_siswa)
        .json(json!({ "order_id": order_id }))
        .await;
    settle
        .assert_ok()
        .assert_json_path("status", "settlement")
        .assert_json_path("invoice_number", nomor_invoice(&order_id));

    // Enroll purchased tercatat.
    let enrollment = Enrollment::first_where(Enrollment::user_id.eq(siswa.id) & Enrollment::course_id.eq(course.id))
        .await?
        .expect("enroll purchased harus tercatat setelah settlement");
    assert_eq!(enrollment.source, "purchased");

    // Ledger: fee 10% dari gross 75.000 -> 7.500, net 67.500.
    let payment = Payment::first_where(Payment::order_id.eq(order_id.clone()))
        .await?
        .expect("payment harus tetap ada");
    assert_eq!(payment.status, "settlement");
    assert!(!payment.fulfillment_pending, "fulfillment harus tuntas");
    let ledger = EarningsLedger::first_where(EarningsLedger::transaction_id.eq(payment.id))
        .await?
        .expect("ledger pendapatan harus terbit");
    assert_eq!(ledger.mentor_id, mentor.id);
    assert_eq!(ledger.gross, 75_000);
    assert_eq!(ledger.platform_fee_percent, 10.0);
    assert_eq!(ledger.net, 67_500);

    // Kupon terpakai sekali.
    let kupon_terbaca = Coupon::find(kupon.id).await?.expect("kupon harus ada");
    assert_eq!(kupon_terbaca.used_count, 1);

    // Invoice terbit dengan nomor deterministik INV- dari domain.
    let invoice = Invoice::first_where(Invoice::order_id.eq(order_id.clone()))
        .await?
        .expect("invoice harus terbit setelah settlement");
    assert_eq!(invoice.number, nomor_invoice(&order_id));
    assert!(invoice.number.starts_with("INV-"));
    assert_eq!(invoice.amount, 75_000);
    assert_eq!(invoice.discount_amount, 25_000);

    // PDF invoice: 200, application/pdf, awalan %PDF.
    let pdf = app
        .get(format!("/api/invoices/{order_id}/pdf"))
        .with_cookies_from(&login_siswa)
        .await;
    pdf.assert_ok().assert_header("content-type", "application/pdf");
    assert!(
        pdf.text().starts_with("%PDF"),
        "awalan PDF: {:?}",
        &pdf.text()[..8.min(pdf.text().len())]
    );

    // Payout oleh siswa (bukan admin) -> 403.
    app.post("/api/admin/payouts")
        .with_cookies_from(&login_siswa)
        .json(json!({
            "mentor_id": mentor.id,
            "amount": 50_000,
            "bank_info": "BCA 1234567890 a.n. Mentor Uji"
        }))
        .await
        .assert_forbidden();

    // Payout admin dibuat langsung paid; reject dari paid -> 422.
    let buat = app
        .post("/api/admin/payouts")
        .with_cookies_from(&login_admin)
        .json(json!({
            "mentor_id": mentor.id,
            "amount": 50_000,
            "bank_info": "BCA 1234567890 a.n. Mentor Uji"
        }))
        .await;
    buat.assert_ok().assert_json_path("status", "paid");
    let payout_id = buat.json()["id"].as_u64().expect("payout membawa id");

    app.post(format!("/api/admin/payouts/{payout_id}/reject"))
        .with_cookies_from(&login_admin)
        .json(json!({ "note": "Alasan penolakan payout uji ini" }))
        .await
        .assert_status(422);

    let payout = Payout::find(payout_id).await?.expect("payout harus ada");
    assert_eq!(payout.status, "paid", "reject dari paid tidak boleh mengubah status");

    Ok(())
}

#[laravel::test]
async fn gagal_pembayaran_http_tanpa_login_dan_checkout_gratis(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let login_siswa = masuk(&app, &siswa).await;

    let course_gratis = create!(Course {
        title: "Kursus Gratis HTTP",
        slug: format!("http-gratis-{}", mentor.id),
        summary: "Ringkasan uji HTTP",
        description: "Deskripsi uji HTTP yang cukup panjang",
        price: 0,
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

    // Tanpa sesi: checkout menolak.
    app.post("/api/payments/create")
        .json(json!({ "course_id": course_gratis.id }))
        .await
        .assert_unauthorized();

    // Checkout kursus gratis lewat pembayaran -> 422 (cukup enroll langsung).
    app.post("/api/payments/create")
        .with_cookies_from(&login_siswa)
        .json(json!({ "course_id": course_gratis.id }))
        .await
        .assert_status(422);

    Ok(())
}

#[laravel::test]
async fn sukses_pembayaran_agregat_pendapatan_seluruh_transaksi_lunas(_app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let course = create!(Course {
        title: "Kursus Agregat Pendapatan",
        slug: format!("http-agregat-pendapatan-{}", mentor.id),
        summary: "Ringkasan uji agregat",
        description: "Deskripsi uji agregat yang cukup panjang",
        price: 1_000,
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

    // Lebih dari satu halaman (100 baris): agregat database tetap menjumlah semua.
    for i in 0..105 {
        create!(Payment {
            user_id: siswa.id,
            course_id: course.id,
            mentor_id: mentor.id,
            order_id: format!("AGREGAT-LUNAS-{i}"),
            gross_amount: 1_000,
            status: "settlement",
            ..
        })
        .await?;
    }
    // Bukan lunas: tidak ikut dijumlah.
    create!(Payment {
        user_id: siswa.id,
        course_id: course.id,
        mentor_id: mentor.id,
        order_id: "AGREGAT-PENDING".to_owned(),
        gross_amount: 9_000_000,
        status: "pending",
        ..
    })
    .await?;
    create!(Payment {
        user_id: siswa.id,
        course_id: course.id,
        mentor_id: mentor.id,
        order_id: "AGREGAT-REFUND".to_owned(),
        gross_amount: 500,
        status: "refund",
        ..
    })
    .await?;

    let agregat = app::modules::pembayaran::actions::agregat_pendapatan()
        .await
        .expect("agregat pendapatan harus sukses");
    assert_eq!(agregat.total, 105_000);
    assert_eq!(agregat.jumlah, 105);

    Ok(())
}

#[laravel::test(app = aplikasi_webhook_valid)]
async fn sukses_webhook_pembayaran_bertanda_tangan_valid_settlement_terapply(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;

    let course = create!(Course {
        title: "Kursus Webhook HTTP",
        slug: format!("http-webhook-{}", mentor.id),
        summary: "Ringkasan uji webhook",
        description: "Deskripsi uji webhook yang cukup panjang",
        price: 75_000,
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

    // Order pending dibuat langsung (gateway nyata tidak dipanggil);
    // yang diuji adalah jalur HTTP webhook-nya.
    let order_id = format!("http-webhook-order-{}", siswa.id);
    let payment = create!(Payment {
        user_id: siswa.id,
        course_id: course.id,
        mentor_id: mentor.id,
        order_id: order_id.clone(),
        gross_amount: 75_000,
        coupon_code: None::<String>,
        discount_amount: 0,
        status: "pending",
        snap_token: "",
        redirect_url: "",
        payment_type: "",
        settled_at: None::<laravel::time::Timestamp>,
        fulfillment_pending: false,
        ..
    })
    .await?;

    // Signature dihitung dari domain pembayaran dengan server key yang
    // sama yang di-inject via `with_envs` pada builder aplikasi.
    let signature_key = tanda_tangan_untuk(&order_id, "200", "75000.00", SERVER_KEY_UJI);
    app.post("/api/payments/webhook")
        .json(json!({
            "order_id": order_id,
            "status_code": "200",
            "gross_amount": "75000.00",
            "signature_key": signature_key,
            "transaction_status": "settlement",
            "payment_type": "bank_transfer",
        }))
        .await
        .assert_ok()
        .assert_json_path("handled", true);

    // Settlement ter-apply: dibaca ulang dari DB, bukan hanya respons.
    let payment = Payment::find(payment.id).await?.expect("payment harus tetap ada");
    assert_eq!(payment.status, "settlement");
    assert!(payment.settled_at.is_some(), "settled_at harus terisi");
    assert!(!payment.fulfillment_pending, "fulfillment harus tuntas");

    let enrollment = Enrollment::first_where(Enrollment::user_id.eq(siswa.id) & Enrollment::course_id.eq(course.id))
        .await?
        .expect("enroll purchased harus tercatat setelah webhook settlement");
    assert_eq!(enrollment.source, "purchased");

    let ledger = EarningsLedger::first_where(EarningsLedger::transaction_id.eq(payment.id))
        .await?
        .expect("ledger pendapatan harus terbit");
    assert_eq!(ledger.gross, 75_000);
    assert_eq!(ledger.platform_fee_percent, 10.0);
    assert_eq!(ledger.net, 67_500);

    let invoice = Invoice::first_where(Invoice::order_id.eq(order_id.clone()))
        .await?
        .expect("invoice harus terbit setelah webhook settlement");
    assert_eq!(invoice.number, nomor_invoice(&order_id));
    assert_eq!(invoice.amount, 75_000);

    Ok(())
}

#[laravel::test]
async fn sukses_pembayaran_ekspor_csv_pendapatan_mentor_dan_payout_admin(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    let _queue = queue::fake();

    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let login_mentor = masuk(&app, &mentor).await;
    let login_siswa = masuk(&app, &siswa).await;
    let login_admin = masuk(&app, &admin).await;

    let course = create!(Course {
        title: "Kursus CSV Pembayaran",
        slug: format!("http-csv-pembayaran-{}", mentor.id),
        summary: "Ringkasan uji CSV",
        description: "Deskripsi uji HTTP yang cukup panjang",
        price: 100_000,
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
    let payment = create!(Payment {
        user_id: siswa.id,
        course_id: course.id,
        mentor_id: mentor.id,
        order_id: "CSV-ORDER-UJI-1".to_owned(),
        gross_amount: 100_000,
        coupon_code: None::<String>,
        discount_amount: 0,
        status: "settlement",
        snap_token: "",
        redirect_url: "",
        payment_type: "",
        settled_at: None::<laravel::time::Timestamp>,
        fulfillment_pending: false,
        ..
    })
    .await?;
    create!(EarningsLedger {
        transaction_id: payment.id,
        mentor_id: mentor.id,
        gross: 100_000,
        platform_fee_percent: 10.0,
        net: 90_000,
        settled_at: None::<laravel::time::Timestamp>,
        ..
    })
    .await?;

    // CSV pendapatan mentor: header + baris ledger dengan order dan nilai.
    let ekspor = app
        .get("/api/payments/mentor/earnings.csv")
        .with_cookies_from(&login_mentor)
        .await;
    ekspor
        .assert_ok()
        .assert_header_contains("content-type", "text/csv")
        .assert_header_contains("content-disposition", "pendapatan.csv");
    let csv = ekspor.text();
    assert!(csv.starts_with('\u{feff}'), "CSV ekspor memakai BOM UTF-8");
    assert!(csv.contains("order_id,settled_at,gross,fee,net"), "header CSV: {csv}");
    assert!(csv.contains("CSV-ORDER-UJI-1"), "baris order: {csv}");
    assert!(
        csv.contains("\"100000\",\"10000\",\"90000\""),
        "nilai gross/fee/net: {csv}"
    );

    // Bukan mentor: ditolak.
    app.get("/api/payments/mentor/earnings.csv")
        .with_cookies_from(&login_siswa)
        .await
        .assert_forbidden();

    // Payout admin lalu ekspor CSV-nya.
    app.post("/api/admin/payouts")
        .with_cookies_from(&login_admin)
        .json(json!({
            "mentor_id": mentor.id,
            "amount": 50_000,
            "bank_info": "BCA 1234567890 a.n. Mentor CSV"
        }))
        .await
        .assert_ok()
        .assert_json_path("status", "paid");

    let ekspor_payout = app
        .get("/api/admin/payouts/export?status=paid")
        .with_cookies_from(&login_admin)
        .await;
    ekspor_payout
        .assert_ok()
        .assert_header_contains("content-type", "text/csv")
        .assert_header_contains("content-disposition", "payouts.csv");
    let csv_payout = ekspor_payout.text();
    assert!(csv_payout.contains(mentor.name.as_str()), "nama mentor: {csv_payout}");
    assert!(csv_payout.contains("50000"), "jumlah payout: {csv_payout}");
    assert!(csv_payout.contains("paid"), "status payout: {csv_payout}");

    // Filter status lain: baris paid tidak ikut.
    let kosong = app
        .get("/api/admin/payouts/export?status=pending")
        .with_cookies_from(&login_admin)
        .await;
    kosong.assert_ok();
    assert!(!kosong.text().contains(mentor.name.as_str()));

    // Status tak dikenal -> 422; non-admin -> 403.
    app.get("/api/admin/payouts/export?status=entah")
        .with_cookies_from(&login_admin)
        .await
        .assert_unprocessable();
    app.get("/api/admin/payouts/export")
        .with_cookies_from(&login_siswa)
        .await
        .assert_forbidden();

    Ok(())
}
