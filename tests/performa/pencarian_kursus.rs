use std::time::{Duration, Instant};

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Category, Course};
use app::testing::performa::{PenghitungKueri, kueri_konstan, periksa};
use laravel::db::Json;
use laravel::http::client;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn buat_kursus(mentor_id: u64, category_id: u64, indeks: usize) -> laravel::Result<Course> {
    create!(Course {
        title: format!("Rust Performa {indeks}"),
        slug: format!("rust-performa-{mentor_id}-{indeks}"),
        summary: "Ringkasan pencarian performa",
        description: format!("Deskripsi panjang kursus performa {indeks} untuk pencarian."),
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        students_count: indeks as i64,
        mentor_id,
        category_id: Some(category_id),
        ..
    })
    .await
}

#[laravel::test]
#[ignore = "suite performa dijalankan terpisah (release)"]
async fn performa_pencarian_kursus(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() {
        password: "password",
        is_active: true,
        role: Role::Mentor
    })
    .await?;
    let kategori = create!(Category {
        name: "Pemrograman Performa",
        slug: format!("pemrograman-performa-{}", mentor.id),
        description: "Kategori uji performa pencarian",
    })
    .await?;

    // ES mati tiruan: semua panggilan keluar gagal koneksi -> fallback SQL
    // (pola tests/pencarian_http.rs), tanpa bergantung ES hidup.
    let _http = client::fake().with("*", client::failed_connection());
    let hitung = PenghitungKueri::mulai();

    for indeks in 0..5 {
        buat_kursus(mentor.id, kategori.id, indeks).await?;
    }
    hitung.reset();
    let mulai = Instant::now();
    let respon = app.get("/api/search/courses?sort=popular").await;
    respon.assert_ok();
    let badan: serde_json::Value = respon.json();
    assert_eq!(badan["source"], "sql", "ES gagal wajib fallback SQL: {badan}");
    assert_eq!(badan["total"], 5, "total 5 kursus: {badan}");
    periksa("pencarian_kursus (5 kursus)", Duration::from_secs(5), mulai.elapsed());
    let kueri_kecil = hitung.jumlah();
    eprintln!("[performa] pencarian sql (5): {:?}", hitung.daftar_sql());

    for indeks in 5..50 {
        buat_kursus(mentor.id, kategori.id, indeks).await?;
    }
    hitung.reset();
    let mulai = Instant::now();
    let respon = app.get("/api/search/courses?sort=popular").await;
    respon.assert_ok();
    let badan: serde_json::Value = respon.json();
    assert_eq!(badan["source"], "sql", "ES gagal wajib fallback SQL: {badan}");
    assert_eq!(badan["total"], 50, "total 50 kursus: {badan}");
    periksa("pencarian_kursus (50 kursus)", Duration::from_secs(5), mulai.elapsed());
    let kueri_besar = hitung.jumlah();
    eprintln!("[performa] pencarian sql (50): {:?}", hitung.daftar_sql());

    kueri_konstan("pencarian_kursus", kueri_kecil, kueri_besar);
    Ok(())
}
