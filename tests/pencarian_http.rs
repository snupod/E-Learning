//! Feature test HTTP modul pencarian: `GET /api/search/courses`
//! publik lewat jalur fallback SQL (ES gagal via HTTP fake framework,
//! jadi test tidak bergantung Elasticsearch hidup) dan
//! `POST /api/admin/search/reindex` admin. Reindex nyata ke ES lokal
//! hanya pada test `#[ignore]` terpisah di berkas ini.

use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Category, Course};
use laravel::db::Json;
use laravel::http::client;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn pengguna(role: Role) -> laravel::Result<User> {
    create!(User::factory() { password: "password", is_active: true, role }).await
}

/// Dataset tetap: dua kursus "Rust" (satu gratis beginner di kat1, satu
/// berbayar intermediate 50 siswa), satu "Desain Grafis" gratis 10 siswa
/// di kat2, dan satu draft 999 siswa yang wajib tersaring keluar.
struct Dataset {
    kat1: Category,
    kat2: Category,
    _mentor: User,
}

async fn buat_dataset() -> laravel::Result<Dataset> {
    let mentor = pengguna(Role::Mentor).await?;
    let kat1 = create!(Category {
        name: "Pemrograman",
        slug: "pemrograman-uji",
        description: "Kategori pemrograman uji",
    })
    .await?;
    let kat2 = create!(Category {
        name: "Desain",
        slug: "desain-uji",
        description: "Kategori desain uji",
    })
    .await?;

    buat_kursus(
        mentor.id,
        "Rust Dasar",
        "rust-dasar-uji",
        "Dasar Rust untuk pemula",
        0,
        "beginner",
        5,
        Some(kat1.id),
        "published",
    )
    .await?;
    buat_kursus(
        mentor.id,
        "Rust Lanjutan",
        "rust-lanjutan-uji",
        "Rust tingkat lanjut",
        99_000,
        "intermediate",
        50,
        Some(kat1.id),
        "published",
    )
    .await?;
    buat_kursus(
        mentor.id,
        "Desain Grafis",
        "desain-grafis-uji",
        "Desain untuk semua",
        0,
        "beginner",
        10,
        Some(kat2.id),
        "published",
    )
    .await?;
    buat_kursus(
        mentor.id,
        "Rust Draft Rahasia",
        "rust-draft-uji",
        "Belum terbit",
        0,
        "beginner",
        999,
        Some(kat1.id),
        "draft",
    )
    .await?;

    Ok(Dataset {
        kat1,
        kat2,
        _mentor: mentor,
    })
}

#[allow(clippy::too_many_arguments)]
async fn buat_kursus(
    mentor_id: u64,
    title: &str,
    slug: &str,
    summary: &str,
    price: i64,
    difficulty: &str,
    students_count: i64,
    category_id: Option<u64>,
    status: &str,
) -> laravel::Result<Course> {
    create!(Course {
        title: title.to_owned(),
        slug: slug.to_owned(),
        summary: summary.to_owned(),
        description: format!("Deskripsi panjang {title} untuk pencarian uji."),
        price,
        difficulty: difficulty.to_owned(),
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: status.to_owned(),
        students_count,
        mentor_id,
        category_id,
        ..
    })
    .await
}

fn judul_hasil(body: &serde_json::Value) -> Vec<String> {
    body["items"]
        .as_array()
        .expect("hasil pencarian: {items:[...]}")
        .iter()
        .map(|item| item["title"].as_str().expect("kartu wajib punya title").to_owned())
        .collect()
}

#[laravel::test]
async fn pencarian_publik_fallback_sql_urut_popular_dan_facet(app: Application) -> laravel::Result<()> {
    let data = buat_dataset().await?;
    // ES mati tiruan: setiap panggilan keluar gagal koneksi -> fallback SQL.
    let http = client::fake().with("*", client::failed_connection());

    let respon = app.get("/api/search/courses?sort=popular").await;
    respon.assert_ok();
    http.assert_sent(|request| request.url().contains("_search"));

    let body: serde_json::Value = respon.json();
    assert_eq!(body["source"], "sql", "ES gagal wajib jatuh ke fallback SQL: {body}");
    assert_eq!(body["total"], 3, "draft tidak boleh ikut: {body}");
    assert_eq!(
        judul_hasil(&body),
        ["Rust Lanjutan", "Desain Grafis", "Rust Dasar"],
        "urut popular = students_count desc: {body}"
    );

    // Facet: kat1 berisi 2 kursus terbit, kat2 berisi 1; gratis = 2.
    assert_eq!(body["facets"]["free"], 2);
    let kategori = body["facets"]["categories"]
        .as_array()
        .expect("facets.categories wajib array");
    let hitung = |id: u64| {
        let id_teks = id.to_string();
        kategori
            .iter()
            .find(|item| item["id"].as_str() == Some(id_teks.as_str()))
            .and_then(|item| item["count"].as_u64())
    };
    assert_eq!(hitung(data.kat1.id), Some(2), "facet kat1: {body}");
    assert_eq!(hitung(data.kat2.id), Some(1), "facet kat2: {body}");

    Ok(())
}

#[laravel::test]
async fn pencarian_filter_q_kategori_dan_tingkat(app: Application) -> laravel::Result<()> {
    let data = buat_dataset().await?;
    let _http = client::fake().with("*", client::failed_connection());

    // q cocok pada judul/ringkasan (fallback SQL), urut popular.
    let respon = app.get("/api/search/courses?q=rust&sort=popular").await;
    respon.assert_ok();
    let body: serde_json::Value = respon.json();
    assert_eq!(body["source"], "sql");
    assert_eq!(body["total"], 2);
    assert_eq!(judul_hasil(&body), ["Rust Lanjutan", "Rust Dasar"]);

    // Filter kategori.
    let respon = app
        .get(format!("/api/search/courses?category_id={}", data.kat2.id))
        .await;
    respon.assert_ok();
    let body: serde_json::Value = respon.json();
    assert_eq!(body["total"], 1);
    assert_eq!(judul_hasil(&body), ["Desain Grafis"]);

    // Filter tingkat kesulitan.
    let respon = app.get("/api/search/courses?difficulty=intermediate").await;
    respon.assert_ok();
    let body: serde_json::Value = respon.json();
    assert_eq!(body["total"], 1);
    assert_eq!(judul_hasil(&body), ["Rust Lanjutan"]);

    Ok(())
}

#[laravel::test]
async fn pencarian_paginasi_limit_halaman_dan_batas_jendela(app: Application) -> laravel::Result<()> {
    buat_dataset().await?;
    let _http = client::fake().with("*", client::failed_connection());

    // Halaman kedua dengan limit 2: total tetap 3, satu item tersisa.
    app.get("/api/search/courses?sort=popular&limit=2&page=2")
        .await
        .assert_ok()
        .assert_json_path("total", 3)
        .assert_json_path("page", 2)
        .assert_json_path("limit", 2)
        .assert_json_count_at("items", 1)
        .assert_json_path("items.0.title", "Rust Dasar");

    // Halaman di luar jendela 10.000 ditolak domain (422).
    app.get("/api/search/courses?page=10001").await.assert_unprocessable();

    Ok(())
}

#[laravel::test]
async fn pencarian_free_only_dan_filter_bahasa(app: Application) -> laravel::Result<()> {
    let data = buat_dataset().await?;
    let mentor = pengguna(Role::Mentor).await?;
    let _http = client::fake().with("*", client::failed_connection());

    // Satu kursus berbahasa Inggris berbayar menambah keragaman filter.
    create!(Course {
        title: "English Course",
        slug: "english-course-uji",
        summary: "Kursus bahasa Inggris",
        description: "Deskripsi kursus bahasa Inggris untuk pencarian uji.",
        price: 50_000,
        difficulty: "beginner",
        language: "en",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        students_count: 1,
        mentor_id: mentor.id,
        category_id: Some(data.kat1.id),
        ..
    })
    .await?;

    app.get("/api/search/courses?free_only=true")
        .await
        .assert_ok()
        .assert_json_path("total", 2);
    app.get("/api/search/courses?language=en")
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("items.0.title", "English Course");
    app.get("/api/search/courses?language=id")
        .await
        .assert_ok()
        .assert_json_path("total", 3);

    Ok(())
}

#[laravel::test]
async fn pencarian_pemutus_terbuka_setelah_tiga_kegagalan_beruntun(app: Application) -> laravel::Result<()> {
    buat_dataset().await?;
    let http = client::fake().with("*", client::failed_connection());

    // Tiga kegagalan beruntun membuka pemutus 30 detik.
    for _ in 0..3 {
        app.get("/api/search/courses")
            .await
            .assert_ok()
            .assert_json_path("source", "sql");
    }
    http.assert_sent_count(3);

    // Selama pemutus terbuka: langsung fallback SQL tanpa memanggil ES.
    app.get("/api/search/courses")
        .await
        .assert_ok()
        .assert_json_path("source", "sql");
    http.assert_sent_count(3);

    Ok(())
}

#[laravel::test]
async fn pencarian_pemutus_terbuka_langsung_dari_cache(app: Application) -> laravel::Result<()> {
    buat_dataset().await?;
    let http = client::fake().with("*", client::failed_connection());

    // Keadaan pemutus dibaca dari cache framework; isi terbuka paksa.
    laravel::cache::put(
        "pencarian:pemutus",
        json!({ "gagal_beruntun": 3, "terbuka_sampai_ms": u64::MAX }),
        std::time::Duration::from_secs(60),
    )
    .await?;

    app.get("/api/search/courses")
        .await
        .assert_ok()
        .assert_json_path("source", "sql");
    http.assert_nothing_sent();

    Ok(())
}

#[laravel::test]
async fn pencarian_jalur_es_palsu_membawa_highlight_dan_facet(app: Application) -> laravel::Result<()> {
    let _http = client::fake().with(
        "*",
        json!({
            "hits": {
                "total": { "value": 1, "relation": "eq" },
                "hits": [{
                    "_source": {
                        "id": "7",
                        "title": "Rust Dasar",
                        "slug": "rust-dasar-uji",
                        "summary": "Dasar Rust untuk pemula",
                        "price": 0,
                        "currency": "IDR",
                        "status": "published",
                        "isFree": true,
                        "studentsCount": 5,
                        "ratingAvg": 4.5,
                        "ratingCount": 2,
                        "mentorName": "Mentor Uji",
                        "categoryName": "Pemrograman",
                        "categoryId": "1",
                        "difficulty": "beginner",
                        "language": "id",
                        "thumbnailKey": "",
                        "featured": false,
                        "createdAt": "2026-01-01T00:00:00Z"
                    },
                    "highlight": { "title": ["Rust <em>Dasar</em>"] }
                }]
            },
            "aggregations": {
                "categories": { "buckets": [{ "key": "1", "doc_count": 1 }] },
                "free": { "doc_count": 1 }
            }
        }),
    );

    app.get("/api/search/courses?q=rust")
        .await
        .assert_ok()
        .assert_json_path("source", "elasticsearch")
        .assert_json_path("total", 1)
        .assert_json_path("items.0.title", "Rust Dasar")
        .assert_json_path("items.0.highlight.title.0", "Rust <em>Dasar</em>")
        .assert_json_path("facets.free", 1)
        .assert_json_path("facets.categories.0.id", "1")
        .assert_json_path("facets.categories.0.count", 1);

    Ok(())
}

#[laravel::test]
async fn sinkron_kursus_dan_berkala_lewat_es_palsu(_app: Application) -> laravel::Result<()> {
    use laravel::http::Method;

    let mentor = pengguna(Role::Mentor).await?;
    let terbit = buat_kursus(
        mentor.id,
        "Kursus Sinkron",
        "kursus-sinkron-uji",
        "Ringkasan sinkron",
        0,
        "beginner",
        0,
        None,
        "published",
    )
    .await?;
    let draft = buat_kursus(
        mentor.id,
        "Kursus Draft Sinkron",
        "kursus-draft-sinkron-uji",
        "Ringkasan draft sinkron",
        0,
        "beginner",
        0,
        None,
        "draft",
    )
    .await?;

    let http = client::fake().with("*", json!({ "acknowledged": true }));
    app::modules::pencarian::actions::sinkronkan_satu_kursus(terbit.id)
        .await
        .expect("kursus terbit diindeks");
    app::modules::pencarian::actions::sinkronkan_satu_kursus(draft.id)
        .await
        .expect("kursus draft dihapus dari indeks");
    http.assert_sent_count(2);
    http.assert_sent(|request| {
        request.method() == Method::PUT && request.url().contains(&format!("_doc/{}", terbit.id))
    });
    http.assert_sent(|request| {
        request.method() == Method::DELETE && request.url().contains(&format!("_doc/{}", draft.id))
    });
    drop(http);

    // Sinkron berkala menelan kegagalan ES (pencarian memakai fallback SQL).
    let _http_gagal = client::fake().with("*", client::failed_connection());
    app::modules::pencarian::actions::sinkronkan_berkala()
        .await
        .expect("sinkron berkala tidak melempar saat ES mati");

    Ok(())
}

/// Field query opsional bersifat lenient di framework (`Query<T>` di
/// docs validation: nilai tak valid dijatuhkan ke fallback) — jadi
/// `difficulty=expert`/`sort=acak` berperilaku seperti tanpa filter itu,
/// bukan 422. Test ini mengunci perilaku teramati API-nya.
#[laravel::test]
async fn pencarian_query_asing_dijatuhkan_ke_tanpa_filter(app: Application) -> laravel::Result<()> {
    buat_dataset().await?;
    let _http = client::fake().with("*", client::failed_connection());

    for url in ["/api/search/courses?difficulty=expert", "/api/search/courses?sort=acak"] {
        let respon = app.get(url).await;
        respon.assert_ok();
        let body: serde_json::Value = respon.json();
        assert_eq!(body["total"], 3, "{url} wajib jatuh ke tanpa filter: {body}");
    }

    Ok(())
}

#[laravel::test]
async fn reindex_admin_es_mati_500_nonadmin_403_tamu_401(app: Application) -> laravel::Result<()> {
    let _http = client::fake().with("*", client::failed_connection());
    let admin = pengguna(Role::Admin).await?;
    let siswa = pengguna(Role::Student).await?;

    // Tamu: gerbang Authenticate.
    app.post("/api/admin/search/reindex").await.assert_status(401);

    // Masuk tetapi bukan admin (ditegakkan handler).
    app.post("/api/admin/search/reindex")
        .acting_as(&siswa)
        .await
        .assert_status(403);

    // Admin sah, tetapi ES mati (fake gagal koneksi) -> galat jujur 500
    // dari actions `gagal_es` (Sistem), bukan sukses palsu. Tidak ada
    // network ES nyata yang disentuh test reguler ini.
    app.post("/api/admin/search/reindex")
        .acting_as(&admin)
        .await
        .assert_status(500);

    Ok(())
}

/// Reindex nyata: butuh Elasticsearch lokal hidup di `ES_NODE`
/// (`.env` menunjuk 127.0.0.1:9200). Mengubah indeks lokal
/// (`ES_INDEX_COURSES`) — jalankan manual, jangan di suite reguler:
/// `cargo test --test pencarian_http -- --ignored reindex_es_lokal_nyata`
#[laravel::test]
#[ignore = "butuh Elasticsearch lokal hidup di ES_NODE; reindex nyata mengubah indeks lokal (lihat doc test)"]
async fn reindex_es_lokal_nyata(app: Application) -> laravel::Result<()> {
    let admin = pengguna(Role::Admin).await?;

    let respon = app.post("/api/admin/search/reindex").acting_as(&admin).await;
    respon.assert_ok();
    let body: serde_json::Value = respon.json();
    assert!(body["reindexed"].is_number(), "respons wajib membawa jumlah: {body}");

    // Audit reindex tercatat seperti aplikasi lama.
    app.assert_database_has(
        "audit_logs",
        json!({
            "actor_id": admin.id,
            "actor_role": "admin",
            "action": "search.reindex",
            "target_type": "search",
        }),
    )
    .await;

    Ok(())
}
