//! Kontrak `PencatatStatistikKursus`: tiruan lewat `app.swap_as` untuk unit,
//! plus integrasi bahwa counter jumlah siswa dan rating kursus tidak saling
//! menimpa saat belajar dan sosial menulis.

use std::sync::{Arc, Mutex};

use app::kernel::galat::Galat;
use app::kernel::kontrak::pencatat_statistik_kursus::PencatatStatistikKursus;
use app::kernel::kontrak::penyimpan::MasaDepan;
use app::modules::belajar::actions::{Pelaku as PelakuBelajar, enroll};
use app::modules::belajar::domain::SumberEnrollment;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::actions::{PerubahanCounter, hitung_ulang_counter};
use app::modules::katalog::models::Course;
use app::modules::sosial::actions::{Pelaku as PelakuSosial, simpan_ulasan};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

/// Satu panggilan kontrak yang tercatat tiruan.
#[derive(Clone, Debug, PartialEq)]
enum Panggilan {
    JumlahSiswa { course_id: u64, jumlah: i64 },
    Rating { course_id: u64, rata: f64, jumlah: i64 },
}

#[derive(Default)]
struct PencatatUji {
    panggilan: Mutex<Vec<Panggilan>>,
}

impl PencatatStatistikKursus for PencatatUji {
    fn catat_jumlah_siswa<'a>(&'a self, course_id: u64, jumlah: i64) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            self.panggilan
                .lock()
                .unwrap()
                .push(Panggilan::JumlahSiswa { course_id, jumlah });
            Ok(())
        })
    }

    fn catat_rating<'a>(&'a self, course_id: u64, rata: f64, jumlah: i64) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            self.panggilan.lock().unwrap().push(Panggilan::Rating {
                course_id,
                rata,
                jumlah,
            });
            Ok(())
        })
    }
}

async fn pengguna(role: Role) -> laravel::Result<User> {
    create!(User::factory() { password: "password", is_active: true, role }).await
}

async fn kursus(mentor_id: u64, slug: &str) -> laravel::Result<Course> {
    create!(Course {
        title: "Kursus Kontrak Statistik",
        slug: slug.to_owned(),
        summary: "Ringkasan kontrak statistik",
        description: "Deskripsi kontrak statistik",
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
    .await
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
async fn sukses_kontrak_statistik_modul_hanya_menulis_bagiannya(app: Application) -> laravel::Result<()> {
    let pencatat = Arc::new(PencatatUji::default());
    app.swap_as(Arc::clone(&pencatat) as Arc<dyn PencatatStatistikKursus>);

    let mentor = pengguna(Role::Mentor).await?;
    let siswa = pengguna(Role::Student).await?;
    let course = kursus(mentor.id, "kontrak-unit").await?;

    enroll(
        &PelakuBelajar {
            user_id: siswa.id,
            admin: false,
            mentor: false,
        },
        course.id,
        SumberEnrollment::Free,
    )
    .await?;
    simpan_ulasan(
        &PelakuSosial {
            user_id: siswa.id,
            admin: false,
            mentor: false,
        },
        course.id,
        4,
        Some("Materi jelas"),
        true,
    )
    .await?;

    assert_eq!(
        *pencatat.panggilan.lock().unwrap(),
        vec![
            Panggilan::JumlahSiswa {
                course_id: course.id,
                jumlah: 1,
            },
            Panggilan::Rating {
                course_id: course.id,
                rata: 4.0,
                jumlah: 1,
            },
        ]
    );
    Ok(())
}

#[laravel::test]
async fn alur_kontrak_statistik_siswa_dan_rating_tidak_saling_menimpa(app: Application) -> laravel::Result<()> {
    let mentor = pengguna(Role::Mentor).await?;
    let siswa_satu = pengguna(Role::Student).await?;
    let siswa_dua = pengguna(Role::Student).await?;
    let login_satu = masuk(&app, &siswa_satu).await;
    let login_dua = masuk(&app, &siswa_dua).await;
    let course = kursus(mentor.id, "kontrak-integrasi").await?;

    // Enrollment pertama menulis jumlah siswa saja.
    app.post("/api/enrollments")
        .with_cookies_from(&login_satu)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok();
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.students_count, 1);
    assert_eq!(terbaca.rating_count, 0);

    // Ulasan menulis rating tanpa menghapus jumlah siswa.
    app.post("/api/reviews")
        .with_cookies_from(&login_satu)
        .json(json!({ "course_id": course.id, "rating": 5, "review": "Materi bagus" }))
        .await
        .assert_ok();
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.students_count, 1, "rating tidak boleh menghapus jumlah siswa");
    assert_eq!(terbaca.rating_avg, 5.0);
    assert_eq!(terbaca.rating_count, 1);

    // Enrollment kedua menulis jumlah siswa tanpa menghapus rating.
    app.post("/api/enrollments")
        .with_cookies_from(&login_dua)
        .json(json!({ "course_id": course.id }))
        .await
        .assert_ok();
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.students_count, 2, "siswa baru tidak boleh menghapus rating");
    assert_eq!(terbaca.rating_avg, 5.0);
    assert_eq!(terbaca.rating_count, 1);

    // Ulasan kedua memperbarui agregat rating tanpa menghapus jumlah siswa.
    app.post("/api/reviews")
        .with_cookies_from(&login_dua)
        .json(json!({ "course_id": course.id, "rating": 1, "review": "Kurang cocok" }))
        .await
        .assert_ok();
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(
        terbaca.students_count, 2,
        "rating baru tidak boleh menghapus jumlah siswa"
    );
    assert_eq!(terbaca.rating_avg, 3.0);
    assert_eq!(terbaca.rating_count, 2);

    Ok(())
}

#[laravel::test]
async fn sukses_kontrak_statistik_nilai_di_clamp(app: Application) -> laravel::Result<()> {
    let mentor = pengguna(Role::Mentor).await?;
    let course = kursus(mentor.id, "kontrak-clamp").await?;
    let pencatat = app.resolve::<dyn PencatatStatistikKursus>().await;

    pencatat.catat_jumlah_siswa(course.id, -3).await?;
    pencatat.catat_rating(course.id, 9.0, -2).await?;

    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.students_count, 0);
    assert_eq!(terbaca.rating_avg, 5.0);
    assert_eq!(terbaca.rating_count, 0);
    Ok(())
}

#[laravel::test]
async fn sukses_kontrak_statistik_penulisan_sebagian_tidak_menimpa_bagian_lain(
    _app: Application,
) -> laravel::Result<()> {
    let mentor = pengguna(Role::Mentor).await?;
    let course = kursus(mentor.id, "kontrak-sebagian").await?;

    hitung_ulang_counter(course.id, PerubahanCounter::JumlahSiswa(7)).await?;
    hitung_ulang_counter(course.id, PerubahanCounter::Rating { rata: 4.5, jumlah: 3 }).await?;
    hitung_ulang_counter(course.id, PerubahanCounter::JumlahSiswa(8)).await?;

    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.students_count, 8);
    assert_eq!(terbaca.rating_avg, 4.5);
    assert_eq!(terbaca.rating_count, 3);
    Ok(())
}
