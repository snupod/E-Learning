use app::modules::identitas::models::User;
use app::modules::katalog::models::Course;
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

// `/` kini beranda aplikasi (komponen `Public/Home`), bukan lagi redirect
// ke /courses maupun halaman Welcome scaffold (keduanya sudah dihapus).
#[laravel::test]
async fn sukses_home_render_props(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/Home")
        .has("featured")
        .has("terbaru")
        .has("categories")
        .has("articles")
        .has("stats")
        .etc();
}

#[laravel::test]
async fn sukses_home_menampilkan_unggulan_dan_terbaru(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let kategori_id: Option<u64> = None;
    let unggulan = create!(Course {
        title: "Kursus Unggulan Uji",
        slug: format!("kursus-unggulan-uji-{}", mentor.id),
        summary: "Ringkasan kursus unggulan uji beranda",
        description: "Deskripsi kursus unggulan uji halaman beranda.",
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
    create!(Course {
        title: "Kursus Terbaru Uji",
        slug: format!("kursus-terbaru-uji-{}", mentor.id),
        summary: "Ringkasan kursus terbaru uji beranda",
        description: "Deskripsi kursus terbaru uji halaman beranda.",
        price: 89000,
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
    // Tandai unggulan lewat action katalog (bukan andai id/urutan DB).
    app::modules::katalog::actions::tandai_unggulan(unggulan.id, true)
        .await
        .expect("tandai unggulan harus sukses");

    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/Home")
        .equals("stats.courses", 2)
        .first("featured", |kursus| {
            kursus
                .equals("title", "Kursus Unggulan Uji")
                .equals("featured", true)
                .equals("mentorName", mentor.name.clone())
                .etc()
        })
        .first("terbaru", |kursus| kursus.equals("title", "Kursus Terbaru Uji").etc())
        .etc();

    Ok(())
}
