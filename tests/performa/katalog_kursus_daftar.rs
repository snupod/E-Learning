use std::time::{Duration, Instant};

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Category, Course};
use app::testing::performa::{PenghitungKueri, kueri_konstan, periksa};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn buat_kursus(mentor_id: u64, category_id: u64, indeks: usize) -> laravel::Result<Course> {
    create!(Course {
        title: format!("Kursus Performa Daftar {indeks}"),
        slug: format!("kursus-performa-daftar-{mentor_id}-{indeks}"),
        summary: "Ringkasan kursus performa daftar",
        description: format!("Deskripsi kursus performa daftar {indeks} yang cukup panjang."),
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id,
        category_id: Some(category_id),
        ..
    })
    .await
}

#[laravel::test]
#[ignore = "suite performa dijalankan terpisah (release)"]
async fn performa_katalog_kursus_daftar(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() {
        password: "password",
        is_active: true,
        role: Role::Mentor
    })
    .await?;
    let kategori = create!(Category {
        name: "Kategori Performa Daftar",
        slug: format!("kategori-performa-daftar-{}", mentor.id),
        description: "Kategori uji performa daftar kursus",
    })
    .await?;
    let hitung = PenghitungKueri::mulai();

    for indeks in 0..5 {
        buat_kursus(mentor.id, kategori.id, indeks).await?;
    }
    hitung.reset();
    let mulai = Instant::now();
    app.get("/api/courses?limit=50")
        .await
        .assert_ok()
        .assert_json_path("total", 5);
    periksa(
        "katalog_kursus_daftar (5 kursus)",
        Duration::from_secs(5),
        mulai.elapsed(),
    );
    let kueri_kecil = hitung.jumlah();
    eprintln!("[performa] katalog daftar sql (5): {:?}", hitung.daftar_sql());

    for indeks in 5..50 {
        buat_kursus(mentor.id, kategori.id, indeks).await?;
    }
    hitung.reset();
    let mulai = Instant::now();
    app.get("/api/courses?limit=50")
        .await
        .assert_ok()
        .assert_json_path("total", 50);
    periksa(
        "katalog_kursus_daftar (50 kursus)",
        Duration::from_secs(5),
        mulai.elapsed(),
    );
    let kueri_besar = hitung.jumlah();
    eprintln!("[performa] katalog daftar sql (50): {:?}", hitung.daftar_sql());

    kueri_konstan("katalog_kursus_daftar", kueri_kecil, kueri_besar);
    Ok(())
}
