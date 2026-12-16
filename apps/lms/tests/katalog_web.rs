//! Feature test halaman web katalog: `GET /courses` publik render props.
//! Memakai registrasi aplikasi nyata (`src/routes/web.rs`).

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Category, Course};
use app::modules::sosial::models::Review;
use laravel::db::Json;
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
