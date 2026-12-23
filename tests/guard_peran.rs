//! Feature test guard peran minimum (`require_role`): siswa ditolak 403 di
//! endpoint admin/mentor, mentor lolos guard mentor tetapi ditolak di admin,
//! admin lolos keduanya, tamu ditolak `Authenticate` sebelum guard peran.
//! Pola login memakai cookie sesi nyata seperti `tests/smoke_grup.rs`.

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Coupon, Course};
use app::modules::pembayaran::models::Payment;
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::{TestResponse, prelude::*};

async fn pengguna(role: Role) -> laravel::Result<User> {
    create!(User::factory() { password: "password", is_active: true, role }).await
}

async fn kursus_uji(mentor_id: u64, label: &str, status: &str) -> laravel::Result<Course> {
    create!(Course {
        title: format!("Kursus Guard {label}"),
        slug: format!("guard-{label}-{mentor_id}"),
        summary: "Ringkasan kursus guard peran",
        description: "Deskripsi kursus guard peran yang cukup panjang untuk uji.",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status,
        mentor_id,
        category_id: None,
        ..
    })
    .await
}

async fn masuk_cookie(app: &Application, user: &User) -> TestResponse {
    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(user);
    login
}

#[laravel::test]
async fn siswa_ditolak_403_di_endpoint_admin_dan_mentor(app: Application) -> laravel::Result<()> {
    let siswa = pengguna(Role::Student).await?;
    let login = masuk_cookie(&app, &siswa).await;

    // Web (grup web): halaman admin pengguna & mentor peserta.
    app.get("/admin").with_cookies_from(&login).await.assert_forbidden();
    app.get("/admin/pengguna")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/mentor/peserta")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();

    // Identitas (grup web tanpa awalan /api): daftar pengguna khusus admin.
    app.get("/users").with_cookies_from(&login).await.assert_forbidden();

    // API admin: katalog, pengaturan, pembayaran, pencarian.
    app.get("/api/admin/courses")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/api/admin/pages")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/api/admin/payments")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.post("/api/admin/search/reindex")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.post("/api/admin/coupons")
        .with_cookies_from(&login)
        .json(json!({ "code": "SISWA1", "discount_type": "percent", "discount_value": 10 }))
        .await
        .assert_forbidden();

    // API mentor: kursus katalog.
    app.get("/api/mentor/courses")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn mentor_lolos_guard_mentor_tetapi_ditolak_di_admin(app: Application) -> laravel::Result<()> {
    let mentor = pengguna(Role::Mentor).await?;
    let login = masuk_cookie(&app, &mentor).await;

    // Guard mentor (mentor_atau_admin): lolos, handler/actions menjawab.
    app.get("/api/mentor/courses")
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.get("/mentor/peserta").with_cookies_from(&login).await.assert_ok();
    app.get("/api/payments/mentor/earnings.csv")
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.get("/api/discussions/mentor/unanswered-count")
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.get("/api/enrollments/mentor/participants")
        .with_cookies_from(&login)
        .await
        .assert_ok();

    // Admin tetap tertutup untuk mentor.
    app.get("/admin").with_cookies_from(&login).await.assert_forbidden();
    app.get("/admin/pengguna")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/users").with_cookies_from(&login).await.assert_forbidden();
    app.get("/api/admin/courses")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.post("/api/admin/coupons")
        .with_cookies_from(&login)
        .json(json!({ "code": "MENTOR1", "discount_type": "percent", "discount_value": 10 }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn penulis_lolos_guard_artikel_tetapi_ditolak_di_admin_lain_dan_mentor(app: Application) -> laravel::Result<()> {
    let penulis = pengguna(Role::Writer).await?;
    let login = masuk_cookie(&app, &penulis).await;

    // Artikel: guard Penulis menerima penulis di web dan API.
    app.get("/admin/artikel")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Artikel")
        .has("articles");
    app.get("/api/admin/articles")
        .with_cookies_from(&login)
        .await
        .assert_ok();

    // Admin lain (pengguna, kupon, pembayaran) tetap tertutup.
    app.get("/admin").with_cookies_from(&login).await.assert_forbidden();
    app.get("/admin/pengguna")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/admin/kupon")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/api/admin/payments")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();

    // Guard mentor tidak menerima penulis.
    app.get("/mentor").with_cookies_from(&login).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn pembuat_kursus_lolos_guard_mentor_tetapi_ditolak_di_admin(app: Application) -> laravel::Result<()> {
    let pembuat = pengguna(Role::Creator).await?;
    let login = masuk_cookie(&app, &pembuat).await;

    // Panel kursus: guard Mentor menerima pembuat kursus.
    app.get("/mentor")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Mentor/Dashboard")
        .has("stats");
    app.get("/mentor/kursus").with_cookies_from(&login).await.assert_ok();
    app.get("/api/mentor/courses")
        .with_cookies_from(&login)
        .await
        .assert_ok();

    // Admin tetap tertutup untuk pembuat kursus.
    app.get("/admin").with_cookies_from(&login).await.assert_forbidden();
    app.get("/admin/pengguna")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/admin/artikel")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/api/admin/courses")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();
    app.get("/api/admin/articles")
        .with_cookies_from(&login)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn admin_lolos_guard_admin_dan_mentor(app: Application) -> laravel::Result<()> {
    let admin = pengguna(Role::Admin).await?;
    let login = masuk_cookie(&app, &admin).await;

    app.get("/admin")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .has("stats")
        .has("pendaftar")
        .has("kursus");
    app.get("/admin/pengguna").with_cookies_from(&login).await.assert_ok();
    app.get("/users").with_cookies_from(&login).await.assert_ok();
    app.get("/api/admin/courses")
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.get("/api/admin/pages").with_cookies_from(&login).await.assert_ok();
    app.get("/api/admin/payments")
        .with_cookies_from(&login)
        .await
        .assert_ok();
    app.get("/admin/audit-logs").with_cookies_from(&login).await.assert_ok();

    app.post("/api/admin/coupons")
        .with_cookies_from(&login)
        .json(json!({ "code": "ADMIN10", "discount_type": "percent", "discount_value": 10 }))
        .await
        .assert_ok();
    app.assert_database_has("coupons", json!({ "code": "ADMIN10", "mentor_id": admin.id }))
        .await;

    // Guard mentor menerima admin juga.
    app.get("/api/mentor/courses")
        .with_cookies_from(&login)
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn tamu_ditolak_authenticate_sebelum_guard_peran(app: Application) {
    // API JSON: 401 dari Authenticate (bukan 403 guard peran).
    app.get("/api/mentor/courses")
        .header("accept", "application/json")
        .await
        .assert_status(401);
    app.get("/api/admin/courses")
        .header("accept", "application/json")
        .await
        .assert_status(401);

    // Web: dialihkan ke halaman masuk.
    app.get("/admin").await.assert_redirect();
    app.get("/admin/pengguna").await.assert_redirect();
}

#[laravel::test]
async fn dashboard_admin_menyaring_status_kursus_dan_menjumlah_pendapatan_lunas(
    app: Application,
) -> laravel::Result<()> {
    let admin = pengguna(Role::Admin).await?;
    let mentor = pengguna(Role::Mentor).await?;
    let siswa = pengguna(Role::Student).await?;
    let login = masuk_cookie(&app, &admin).await;

    let terbit = kursus_uji(mentor.id, "dash-terbit", "published").await?;
    let draf = kursus_uji(mentor.id, "dash-draf", "draft").await?;
    let arsip = kursus_uji(mentor.id, "dash-arsip", "archived").await?;

    // Dua lunas + satu pending: agregat hanya menjumlah yang settlement.
    for (order_id, gross, status) in [
        ("DASH-LUNAS-1", 120_000, "settlement"),
        ("DASH-LUNAS-2", 80_000, "settlement"),
        ("DASH-PENDING", 500_000, "pending"),
    ] {
        create!(Payment {
            user_id: siswa.id,
            course_id: terbit.id,
            mentor_id: mentor.id,
            order_id,
            gross_amount: gross,
            status,
            ..
        })
        .await?;
    }

    // Bawaan ?status= terisi: tabel hanya kursus terbit, pendapatan seluruh lunas.
    app.get("/admin")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("filters.status", "published")
        .equals("stats.courseByStatus.published", 1)
        .equals("stats.courseByStatus.draft", 1)
        .equals("stats.revenue", 200_000)
        .equals("stats.revenueCount", 2)
        .has_count("kursus", 1)
        .first("kursus", |kursus| {
            kursus.equals("id", terbit.id).equals("status", "published").etc()
        })
        .etc();

    app.get("/admin?status=draft")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("filters.status", "draft")
        .has_count("kursus", 1)
        .first("kursus", |kursus| {
            kursus.equals("id", draf.id).equals("status", "draft").etc()
        })
        .etc();

    // Semua = seluruh status kecuali arsip (sama dengan daftar admin tanpa filter).
    app.get("/admin?status=all")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("filters.status", "all")
        .has_count("kursus", 2)
        .etc();

    app.get("/admin?status=archived")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_inertia()
        .has_count("kursus", 1)
        .first("kursus", |kursus| {
            kursus.equals("id", arsip.id).equals("status", "archived").etc()
        })
        .etc();

    Ok(())
}

#[laravel::test]
async fn pelaku_kupon_turun_dari_peran_asli_bukan_paksa(app: Application) -> laravel::Result<()> {
    let pemilik = pengguna(Role::Mentor).await?;
    let mentor_lain = pengguna(Role::Mentor).await?;
    let admin = pengguna(Role::Admin).await?;
    let login_pemilik = masuk_cookie(&app, &pemilik).await;
    let login_lain = masuk_cookie(&app, &mentor_lain).await;
    let login_admin = masuk_cookie(&app, &admin).await;

    app.post("/api/mentor/coupons")
        .with_cookies_from(&login_pemilik)
        .json(json!({ "code": "GUARD10", "discount_type": "percent", "discount_value": 10 }))
        .await
        .assert_ok();

    let kupon = Coupon::query()
        .filter(Coupon::code.eq("GUARD10"))
        .first()
        .await?
        .expect("kupon uji harus ada");

    // Pemilik (mentor, pelaku.admin=false dari peran): boleh.
    app.patch(format!("/api/mentor/coupons/{}", kupon.id))
        .with_cookies_from(&login_pemilik)
        .json(json!({ "discount_value": 20 }))
        .await
        .assert_ok();

    // Mentor lain: actions menolak kepemilikan (lapis kedua di bawah guard).
    // Policy kupon handler menolak lebih dulu dengan pesan bawaannya.
    app.patch(format!("/api/mentor/coupons/{}", kupon.id))
        .with_cookies_from(&login_lain)
        .json(json!({ "discount_value": 30 }))
        .await
        .assert_forbidden()
        .assert_see("This action is unauthorized.");

    // Admin lewat rute mentor: pelaku.admin=true diturunkan dari peran asli
    // (sebelum perbaikan handler memaksa false di jalur mentor).
    app.patch(format!("/api/mentor/coupons/{}", kupon.id))
        .with_cookies_from(&login_admin)
        .json(json!({ "discount_value": 40 }))
        .await
        .assert_ok();

    app.assert_database_has("coupons", json!({ "code": "GUARD10", "discount_value": 40 }))
        .await;

    Ok(())
}

#[laravel::test]
async fn policy_kursus_menolak_mentor_lain_dan_mengizinkan_pemilik_dan_admin(app: Application) -> laravel::Result<()> {
    let pemilik = pengguna(Role::Mentor).await?;
    let lain = pengguna(Role::Mentor).await?;
    let admin = pengguna(Role::Admin).await?;
    let login_pemilik = masuk_cookie(&app, &pemilik).await;
    let login_lain = masuk_cookie(&app, &lain).await;
    let login_admin = masuk_cookie(&app, &admin).await;
    let kursus = kursus_uji(pemilik.id, "policy", "draft").await?;
    let url = format!("/api/mentor/courses/{}", kursus.id);

    // Baca: policy CoursePolicy::view menolak mentor lain (pesan bawaan policy).
    app.get(url.as_str())
        .with_cookies_from(&login_lain)
        .await
        .assert_forbidden()
        .assert_see("This action is unauthorized.");
    app.get(url.as_str())
        .with_cookies_from(&login_pemilik)
        .await
        .assert_ok();
    app.get(url.as_str()).with_cookies_from(&login_admin).await.assert_ok();

    // Ubah: pemilik boleh, mentor lain ditolak, admin tetap boleh (lapis actions).
    app.patch(url.as_str())
        .with_cookies_from(&login_lain)
        .json(json!({ "summary": "Ringkasan baru dari mentor lain" }))
        .await
        .assert_forbidden();
    app.patch(url.as_str())
        .with_cookies_from(&login_pemilik)
        .json(json!({ "summary": "Ringkasan baru pemilik kursus" }))
        .await
        .assert_ok();
    app.patch(url.as_str())
        .with_cookies_from(&login_admin)
        .json(json!({ "summary": "Ringkasan baru oleh admin" }))
        .await
        .assert_ok();

    // Duplikasi: policy CoursePolicy::duplicate; admin juga boleh di actions.
    app.post(format!("{url}/duplicate"))
        .with_cookies_from(&login_lain)
        .await
        .assert_forbidden();
    app.post(format!("{url}/duplicate"))
        .with_cookies_from(&login_admin)
        .await
        .assert_ok();

    // Hapus: policy CoursePolicy::delete; actions memang hanya pemilik.
    app.delete(url.as_str())
        .with_cookies_from(&login_lain)
        .await
        .assert_forbidden();
    app.delete(url.as_str())
        .with_cookies_from(&login_pemilik)
        .await
        .assert_ok();

    Ok(())
}
