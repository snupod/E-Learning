use std::time::{Duration, Instant};

use app::modules::belajar::actions;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Course, Lecture, Section};
use app::testing::performa::{PenghitungKueri, kueri_konstan, periksa};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn masuk(app: &Application, user: &User) -> laravel::testing::TestResponse {
    let login = app
        .post("/auth/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_ok().assert_authenticated_as(user);
    login
}

/// Kursus terbit gratis berisi `jumlah` lecture video dalam satu bab,
/// lalu siswa meng-enroll lewat HTTP (pola fixture tests/belajar_http.rs).
async fn buat_kursus_terdaftar(
    app: &Application,
    login_siswa: &laravel::testing::TestResponse,
    mentor_id: u64,
    label: &str,
    jumlah: usize,
) -> laravel::Result<Course> {
    let course = create!(Course {
        title: format!("Kursus Performa Belajar {label}"),
        slug: format!("performa-belajar-{label}-{mentor_id}"),
        summary: "Ringkasan uji performa belajar",
        description: "Deskripsi uji performa belajar yang cukup panjang",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id,
        category_id: None,
        ..
    })
    .await?;
    let section = create!(Section {
        title: "Bab Satu",
        order: 0,
        course_id: course.id,
        ..
    })
    .await?;
    for indeks in 0..jumlah {
        create!(Lecture {
            title: format!("Video {label} {indeks}"),
            lecture_type: "video",
            video_key: format!("video-performa-{label}-{indeks}.mp4"),
            duration_sec: 60,
            order: indeks as i64,
            course_id: course.id,
            section_id: section.id,
            sub_section_id: None,
            ..
        })
        .await?;
    }

    app.post("/api/enrollments")
        .with_cookies_from(login_siswa)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok();

    Ok(course)
}

#[laravel::test]
#[ignore = "suite performa dijalankan terpisah (release)"]
async fn performa_belajar_progres(app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() {
        password: "password",
        is_active: true,
        role: Role::Mentor
    })
    .await?;
    let siswa = create!(User::factory() {
        password: "password",
        is_active: true,
        name: "Siswa Performa"
    })
    .await?;
    let login_siswa = masuk(&app, &siswa).await;
    let hitung = PenghitungKueri::mulai();

    // --- Data kecil: 5 lecture. Hitung ulang progres + tampilan belajar. ---
    let kecil = buat_kursus_terdaftar(&app, &login_siswa, mentor.id, "kecil", 5).await?;

    hitung.reset();
    let mulai = Instant::now();
    let laporan_kecil = actions::hitung_ulang_progres_untuk(siswa.id, kecil.id)
        .await
        .expect("hitung ulang progres kursus kecil harus sukses")
        .expect("enrollment kursus kecil harus ada");
    assert_eq!(laporan_kecil.total, 5);
    assert_eq!(laporan_kecil.percent, 0);
    periksa(
        "belajar_progres hitung_ulang (5 lecture)",
        Duration::from_secs(5),
        mulai.elapsed(),
    );
    let kueri_hitung_kecil = hitung.jumlah();
    eprintln!("[performa] belajar hitung_ulang sql (5): {:?}", hitung.daftar_sql());

    hitung.reset();
    let mulai = Instant::now();
    app.get(format!("/api/learning/{}", kecil.id))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok();
    periksa(
        "belajar_progres tampilan (5 lecture)",
        Duration::from_secs(5),
        mulai.elapsed(),
    );
    let kueri_tampil_kecil = hitung.jumlah();
    eprintln!("[performa] belajar tampilan sql (5): {:?}", hitung.daftar_sql());

    // --- Data besar: 50 lecture. Jalur yang sama harus konstan kuerinya. ---
    let besar = buat_kursus_terdaftar(&app, &login_siswa, mentor.id, "besar", 50).await?;

    hitung.reset();
    let mulai = Instant::now();
    let laporan_besar = actions::hitung_ulang_progres_untuk(siswa.id, besar.id)
        .await
        .expect("hitung ulang progres kursus besar harus sukses")
        .expect("enrollment kursus besar harus ada");
    assert_eq!(laporan_besar.total, 50);
    assert_eq!(laporan_besar.percent, 0);
    periksa(
        "belajar_progres hitung_ulang (50 lecture)",
        Duration::from_secs(5),
        mulai.elapsed(),
    );
    let kueri_hitung_besar = hitung.jumlah();
    eprintln!("[performa] belajar hitung_ulang sql (50): {:?}", hitung.daftar_sql());

    hitung.reset();
    let mulai = Instant::now();
    app.get(format!("/api/learning/{}", besar.id))
        .with_cookies_from(&login_siswa)
        .await
        .assert_ok()
        .assert_see("Video besar 49");
    periksa(
        "belajar_progres tampilan (50 lecture)",
        Duration::from_secs(5),
        mulai.elapsed(),
    );
    let kueri_tampil_besar = hitung.jumlah();
    eprintln!("[performa] belajar tampilan sql (50): {:?}", hitung.daftar_sql());

    kueri_konstan("belajar_progres hitung_ulang", kueri_hitung_kecil, kueri_hitung_besar);
    kueri_konstan("belajar_progres tampilan", kueri_tampil_kecil, kueri_tampil_besar);

    Ok(())
}
