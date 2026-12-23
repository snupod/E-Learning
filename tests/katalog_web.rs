//! Feature test halaman web katalog: `GET /courses` publik render props.
//! Memakai registrasi aplikasi nyata (`src/routes/web.rs`).

use app::events::KursusBerubah;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Article, Category, Coupon, Course};
use app::modules::sosial::models::Review;
use laravel::db::Json;
use laravel::event;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn sukses_katalog_web_courses_render_props(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let kategori = create!(Category {
        name: "Pengujian Web",
        slug: format!("pengujian-web-{}", mentor.id),
        description: "Kategori uji halaman web",
    })
    .await?;
    create!(Course {
        title: "Kursus Web Uji",
        slug: format!("kursus-web-uji-{}", mentor.id),
        summary: "Ringkasan kursus uji halaman web",
        description: "Deskripsi kursus uji halaman web yang cukup panjang untuk lolos validasi.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: kategori.id,
        ..
    })
    .await?;

    // Paksa fallback SQL: buka pemutus pencarian (ES lokal mungkin hidup
    // tetapi indeksnya kosong, sehingga hasil SQL yang deterministik).
    laravel::cache::put(
        "pencarian:pemutus",
        json!({ "gagal_beruntun": 3, "terbuka_sampai_ms": 9_999_999_999_999_u64 }),
        std::time::Duration::from_secs(86_400),
    )
    .await?;

    app.get("/courses")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/Catalog")
        .has("courses")
        .has("facets")
        .has("categories")
        .has("filters")
        .equals("total", 1)
        .first("courses", |kursus| {
            kursus.equals("title", "Kursus Web Uji").equals("isFree", true).etc()
        })
        .etc();

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_web_detail_render_props(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let kategori = create!(Category {
        name: "Pengujian Detail",
        slug: format!("pengujian-detail-{}", mentor.id),
        description: "Kategori uji detail web",
    })
    .await?;
    let slug = format!("kursus-detail-uji-{}", mentor.id);
    let kursus = create!(Course {
        title: "Kursus Detail Uji",
        slug: slug.clone(),
        summary: "Ringkasan kursus detail uji",
        description: "Deskripsi kursus detail uji halaman web.",
        price: 89000,
        difficulty: "beginner",
        language: "id",
        learnings: Json(vec!["Poin belajar uji".to_owned()]),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: kategori.id,
        ..
    })
    .await?;
    let penilai = create!(User::factory() { name: "Penilai Uji", password: "password", is_active: true }).await?;
    create!(Review {
        rating: 5,
        review: "Materi uji sangat jelas",
        course_id: kursus.id,
        user_id: penilai.id,
        ..
    })
    .await?;

    app.get(format!("/courses/{slug}"))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CourseDetail")
        .has("course")
        .has("curriculum")
        .has_count("ulasan", 1)
        .first("ulasan", |u| {
            u.equals("rating", 5)
                .equals("review", "Materi uji sangat jelas")
                .equals("authorName", "Penilai Uji")
                .etc()
        })
        .equals("course.title", "Kursus Detail Uji")
        .equals("course.price", 89000)
        .etc();

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_web_kupon_store_redirect(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;

    app.post("/mentor/kupon")
        .acting_as(&mentor)
        .form([
            ("code", "WEB10"),
            ("discount_type", "percent"),
            ("discount_value", "10"),
            ("max_uses", "0"),
            ("valid_until", "2027-01-31T23:59:59Z"),
            ("is_active", "true"),
        ])
        .await
        .assert_redirect_to("/mentor/kupon");

    app.assert_database_has("coupons", json!({ "code": "WEB10", "mentor_id": mentor.id }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_web_admin_kupon_daftar_buat_ubah_hapus(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;

    app.get("/admin/kupon")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Kupon")
        .has("coupons")
        .has("mentors")
        .has("courses");

    app.post("/admin/kupon")
        .acting_as(&admin)
        .form([
            ("code", "ADMINWEB10"),
            ("discount_type", "percent"),
            ("discount_value", "10"),
            ("max_uses", "5"),
        ])
        .await
        .assert_redirect_to("/admin/kupon");

    app.assert_database_has("coupons", json!({ "code": "ADMINWEB10", "mentor_id": admin.id }))
        .await;

    let kupon = Coupon::query()
        .filter(Coupon::code.eq("ADMINWEB10"))
        .first()
        .await?
        .expect("kupon uji harus ada");

    app.patch(format!("/admin/kupon/{}", kupon.id))
        .acting_as(&admin)
        .json(json!({ "is_active": false }))
        .await
        .assert_redirect_to("/admin/kupon");

    app.assert_database_has("coupons", json!({ "code": "ADMINWEB10", "is_active": false }))
        .await;

    app.delete(format!("/admin/kupon/{}", kupon.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/kupon");

    app.assert_database_missing("coupons", json!({ "code": "ADMINWEB10" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_web_artikel_penulis_bisa_kelola(app: Application) -> laravel::Result<()> {
    let penulis = create!(User::factory() { password: "password", is_active: true, role: Role::Writer }).await?;

    app.get("/admin/artikel")
        .acting_as(&penulis)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Artikel")
        .has("articles");

    app.get("/admin/artikel/baru")
        .acting_as(&penulis)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/ArtikelEditor");

    app.post("/admin/artikel")
        .acting_as(&penulis)
        .form([
            ("title", "Artikel Web Penulis"),
            ("excerpt", "Ringkasan artikel web penulis"),
            ("content", "<p>Isi artikel web penulis.</p>"),
        ])
        .await
        .assert_redirect();

    let artikel = Article::query()
        .filter(Article::title.eq("Artikel Web Penulis"))
        .first()
        .await?
        .expect("artikel penulis harus tersimpan");

    app.get(format!("/admin/artikel/{}", artikel.id))
        .acting_as(&penulis)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/ArtikelEditor")
        .equals("article.title", "Artikel Web Penulis");

    // Rute admin lain tetap tertutup untuk penulis.
    app.get("/admin/kupon").acting_as(&penulis).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_web_pratinjau_artikel_draf_hanya_admin(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() { password: "password", is_active: true, role: Role::Admin }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let artikel = create!(Article {
        title: "Artikel Draf Pratinjau".to_owned(),
        slug: format!("artikel-draf-pratinjau-{}", admin.id),
        excerpt: "Ringkasan draf".to_owned(),
        content: "<p>Isi draf pratinjau.</p>".to_owned(),
        status: "draft".to_owned(),
        author_id: Some(admin.id),
        ..
    })
    .await?;
    let url = format!("/artikel/{}?preview=1", artikel.slug);

    // Tamu dan siswa: pratinjau tidak berlaku, draf tetap 404.
    app.get(url.as_str()).await.assert_not_found();
    app.get(url.as_str()).acting_as(&siswa).await.assert_not_found();

    // Admin yang login: artikel draf tampil dengan banner pratinjau.
    app.get(url.as_str())
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/BlogPost")
        .equals("preview", true)
        .equals("article.title", "Artikel Draf Pratinjau")
        .equals("article.status", "draft")
        .etc();

    // Tanpa ?preview=1 admin pun hanya melihat artikel terbit.
    app.get(format!("/artikel/{}", artikel.slug))
        .acting_as(&admin)
        .await
        .assert_not_found();

    // Setelah diterbitkan, publik melihatnya tanpa banner pratinjau.
    app::modules::katalog::actions::ubah_artikel(
        artikel.id,
        app::modules::katalog::actions::ArtikelTambal {
            status: Some(app::modules::katalog::domain::StatusArtikel::Published),
            ..Default::default()
        },
    )
    .await
    .expect("menerbitkan artikel harus sukses");

    app.get(format!("/artikel/{}", artikel.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/BlogPost")
        .equals("preview", false)
        .equals("article.status", "published")
        .etc();

    Ok(())
}

#[laravel::test]
async fn sukses_katalog_web_ubah_kursus_mengirim_event_pencarian(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true, role: Role::Mentor }).await?;
    let kategori = create!(Category {
        name: "Pengujian Event",
        slug: format!("pengujian-event-{}", mentor.id),
        description: "Kategori uji event pencarian",
    })
    .await?;
    let kursus = create!(Course {
        title: "Kursus Event Uji",
        slug: format!("kursus-event-uji-{}", mentor.id),
        summary: "Ringkasan kursus event uji",
        description: "Deskripsi kursus event uji halaman web yang cukup panjang.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "draft",
        mentor_id: mentor.id,
        category_id: kategori.id,
        ..
    })
    .await?;

    // Event palsu mencegah pendengar menyentuh Elasticsearch saat test.
    let events = event::fake();

    app.patch(format!("/mentor/courses/{}", kursus.id))
        .acting_as(&mentor)
        .json(json!({ "summary": "Ringkasan baru untuk sinkron pencarian" }))
        .await
        .assert_redirect();

    events.assert_dispatched_where::<KursusBerubah>(|e| e.course_id == kursus.id);

    Ok(())
}
