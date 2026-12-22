//! Audit pola `update!` (2026-12-16): semua aksi katalog yang mengubah baris
//! lewat `update!` instance harus tertulis di DB. Setiap langkah dibaca
//! ulang dari DB (`find`/query), bukan dari nilai balikan aksi.

use app::modules::identitas::models::User;
use app::modules::katalog::actions::{
    ArtikelBaru, ArtikelTambal, KuisBaru, KuponBaru, KuponTambal, LectureBaru, LectureTambal, Pelaku, PerubahanCounter,
    TambalKursus, buat_artikel, buat_kategori, buat_kupon, buat_lecture, buat_section, buat_subsection,
    hapus_template_sertifikat, hitung_ulang_counter, pasang_kuis, pasang_template_sertifikat, setujui_kursus,
    simpan_pesan, tandai_kupon_terpakai, tandai_unggulan, tolak_kursus, ubah_artikel, ubah_kategori, ubah_kupon,
    ubah_kursus, ubah_lecture, ubah_section, ubah_subsection,
};
use app::modules::katalog::domain::{
    JenisDiskon, JenisLecture, JenisSoal, SoalBaru, StatusArtikel, TemplateSertifikat,
};
use app::modules::katalog::models::{Article, Category, Coupon, Course, Lecture, Quiz, Section, SubSection};
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn kursus_baru(mentor_id: u64, slug: &str, status: &str) -> laravel::Result<Course> {
    create!(Course {
        title: "Kursus Audit Katalog",
        slug: slug.to_owned(),
        summary: "Ringkasan awal",
        description: "Deskripsi awal",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: status.to_owned(),
        rejection_note: Some("catatan lama".to_owned()),
        mentor_id,
        ..
    })
    .await
}

#[laravel::test]
async fn audit_update_katalog_tersimpan_di_db(_app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let pelaku = Pelaku {
        user_id: mentor.id,
        admin: false,
    };
    let unik = mentor.id;

    // ubah_kategori
    let kategori = buat_kategori(&format!("Kategori Audit {unik}"), Some("desc awal"))
        .await
        .expect("buat kategori harus sukses");
    ubah_kategori(
        kategori.id,
        Some(&format!("Kategori Audit Revisi {unik}")),
        Some("desc audit"),
    )
    .await
    .expect("ubah kategori harus sukses");
    let terbaca = Category::find(kategori.id).await?.expect("kategori harus ada");
    assert_eq!(terbaca.name, format!("Kategori Audit Revisi {unik}"));
    assert_eq!(terbaca.description, "desc audit");

    // simpan_transisi lewat setujui_kursus (pending_review -> published, catatan dibersihkan)
    let course = kursus_baru(mentor.id, &format!("audit-setujui-{unik}"), "pending_review").await?;
    setujui_kursus(course.id).await.expect("setujui kursus harus sukses");
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.status, "published");
    assert_eq!(terbaca.rejection_note, None);

    // tolak_kursus
    let course2 = kursus_baru(mentor.id, &format!("audit-tolak-{unik}"), "pending_review").await?;
    tolak_kursus(course2.id, "Perbaiki deskripsi")
        .await
        .expect("tolak kursus harus sukses");
    let terbaca = Course::find(course2.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.status, "rejected");
    assert_eq!(terbaca.rejection_note.as_deref(), Some("Perbaiki deskripsi"));

    // ubah_kursus (published milik mentor -> kembali pending_review)
    ubah_kursus(
        &pelaku,
        course.id,
        TambalKursus {
            title: Some(format!("Kursus Audit Revisi {unik}")),
            summary: Some("Ringkasan audit revisi".to_owned()),
            price: Some(99000),
            ..Default::default()
        },
    )
    .await
    .expect("ubah kursus harus sukses");
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.title, format!("Kursus Audit Revisi {unik}"));
    assert_eq!(terbaca.summary, "Ringkasan audit revisi");
    assert_eq!(terbaca.price, 99000);
    assert_eq!(terbaca.status, "pending_review");

    // tandai_unggulan + hitung_ulang_counter
    tandai_unggulan(course.id, true)
        .await
        .expect("tandai unggulan harus sukses");
    hitung_ulang_counter(course.id, PerubahanCounter::JumlahSiswa(12))
        .await
        .expect("hitung ulang counter harus sukses");
    hitung_ulang_counter(course.id, PerubahanCounter::Rating { rata: 4.8, jumlah: 5 })
        .await
        .expect("hitung ulang counter harus sukses");
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert!(terbaca.featured);
    assert_eq!(terbaca.students_count, 12);
    assert_eq!(terbaca.rating_avg, 4.8);
    assert_eq!(terbaca.rating_count, 5);

    // simpan_pesan
    simpan_pesan(&pelaku, course.id, "welcome audit", "congrats audit")
        .await
        .expect("simpan pesan harus sukses");
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.welcome_message, "welcome audit");
    assert_eq!(terbaca.congrats_message, "congrats audit");

    // pasang + hapus template sertifikat
    pasang_template_sertifikat(
        &pelaku,
        course.id,
        &TemplateSertifikat {
            image_key: "cert/audit.png".to_owned(),
            nama_x: 10.0,
            nama_y: 20.0,
            kode_x: 30.0,
            kode_y: 40.0,
            nama_font_size: Some(12.0),
            kode_font_size: None,
        },
    )
    .await
    .expect("pasang template harus sukses");
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.cert_image_key.as_deref(), Some("cert/audit.png"));
    assert_eq!(terbaca.cert_name_x, Some(10.0));
    assert_eq!(terbaca.cert_name_font_size, Some(12.0));

    hapus_template_sertifikat(&pelaku, course.id)
        .await
        .expect("hapus template harus sukses");
    let terbaca = Course::find(course.id).await?.expect("kursus harus ada");
    assert_eq!(terbaca.cert_image_key, None);
    assert_eq!(terbaca.cert_name_x, None);

    // ubah_section + ubah_subsection
    let section = buat_section(&pelaku, course.id, "Bab Audit", Some(1))
        .await
        .expect("buat section harus sukses");
    ubah_section(&pelaku, section.id, Some("Bab Audit Revisi"), Some(7))
        .await
        .expect("ubah section harus sukses");
    let terbaca = Section::find(section.id).await?.expect("section harus ada");
    assert_eq!(terbaca.title, "Bab Audit Revisi");
    assert_eq!(terbaca.order, 7);

    let sub = buat_subsection(&pelaku, section.id, "Sub Audit", Some(1))
        .await
        .expect("buat subsection harus sukses");
    ubah_subsection(&pelaku, sub.id, Some("Sub Audit Revisi"), Some(3))
        .await
        .expect("ubah subsection harus sukses");
    let terbaca = SubSection::find(sub.id).await?.expect("subsection harus ada");
    assert_eq!(terbaca.title, "Sub Audit Revisi");
    assert_eq!(terbaca.order, 3);

    // ubah_lecture
    let lecture = buat_lecture(
        &pelaku,
        section.id,
        LectureBaru {
            title: "Materi Audit".to_owned(),
            jenis: JenisLecture::Article,
            sub_section_id: Some(sub.id),
            content_body: Some("isi materi audit".to_owned()),
            video_key: String::new(),
            material_key: String::new(),
            material_name: None,
            material_downloadable: false,
            duration_sec: 0,
            is_preview: false,
            order: Some(1),
        },
    )
    .await
    .expect("buat lecture harus sukses");
    ubah_lecture(
        &pelaku,
        lecture.id,
        LectureTambal {
            title: Some("Materi Audit Revisi".to_owned()),
            duration_sec: Some(321),
            order: Some(9),
            ..Default::default()
        },
    )
    .await
    .expect("ubah lecture harus sukses");
    let terbaca = Lecture::find(lecture.id).await?.expect("lecture harus ada");
    assert_eq!(terbaca.title, "Materi Audit Revisi");
    assert_eq!(terbaca.duration_sec, 321);
    assert_eq!(terbaca.order, 9);
    assert_eq!(terbaca.sub_section_id, Some(sub.id));

    // pasang_kuis dua kali: kedua menimpa Quiz yang ada (situs update existing)
    let soal = || SoalBaru {
        prompt: "Apa ibu kota Indonesia?".to_owned(),
        jenis: JenisSoal::Mcq,
        opsi: vec!["Jakarta".to_owned(), "Bandung".to_owned()],
        indeks_jawaban: Some(0),
    };
    pasang_kuis(
        &pelaku,
        lecture.id,
        KuisBaru {
            pass_score: 60,
            max_attempts: 2,
            show_answers: true,
            questions: vec![soal()],
        },
    )
    .await
    .expect("pasang kuis pertama harus sukses");
    let terbaca = Lecture::find(lecture.id).await?.expect("lecture harus ada");
    assert_eq!(terbaca.lecture_type, "quiz");

    pasang_kuis(
        &pelaku,
        lecture.id,
        KuisBaru {
            pass_score: 80,
            max_attempts: 5,
            show_answers: false,
            questions: vec![soal()],
        },
    )
    .await
    .expect("pasang kuis kedua harus sukses");
    let quiz = Quiz::query()
        .filter(Quiz::lecture_id.eq(lecture.id))
        .first()
        .await?
        .expect("quiz harus ada");
    assert_eq!(quiz.pass_score, 80);
    assert_eq!(quiz.max_attempts, 5);
    assert!(!quiz.show_answers);

    // ubah_artikel
    let artikel = buat_artikel(
        mentor.id,
        ArtikelBaru {
            title: format!("Artikel Audit {unik}"),
            excerpt: "Ringkasan artikel audit".to_owned(),
            content: "Isi artikel audit".to_owned(),
            cover_url: None,
            status: StatusArtikel::Draft,
        },
    )
    .await
    .expect("buat artikel harus sukses");
    ubah_artikel(
        artikel.id,
        ArtikelTambal {
            title: Some(format!("Artikel Audit Revisi {unik}")),
            status: Some(StatusArtikel::Published),
            ..Default::default()
        },
    )
    .await
    .expect("ubah artikel harus sukses");
    let terbaca = Article::find(artikel.id).await?.expect("artikel harus ada");
    assert_eq!(terbaca.title, format!("Artikel Audit Revisi {unik}"));
    assert_eq!(terbaca.status, "published");
    assert!(terbaca.published_at.is_some());

    // ubah_kupon + tandai_kupon_terpakai
    let kode = format!("AUDIT{unik}");
    let kupon = buat_kupon(
        mentor.id,
        KuponBaru {
            code: kode.clone(),
            course_ids: vec![course.id],
            jenis: JenisDiskon::Fixed,
            nilai: 5000,
            max_uses: 10,
            valid_until: None,
            is_active: true,
        },
    )
    .await
    .expect("buat kupon harus sukses");
    ubah_kupon(
        kupon.kupon.id,
        &pelaku,
        KuponTambal {
            nilai: Some(7500),
            max_uses: Some(20),
            is_active: Some(false),
            ..Default::default()
        },
    )
    .await
    .expect("ubah kupon harus sukses");
    let terbaca = Coupon::find(kupon.kupon.id).await?.expect("kupon harus ada");
    assert_eq!(terbaca.discount_value, 7500);
    assert_eq!(terbaca.max_uses, 20);
    assert!(!terbaca.is_active);

    tandai_kupon_terpakai(&kode)
        .await
        .expect("tandai kupon pertama harus sukses");
    tandai_kupon_terpakai(&kode)
        .await
        .expect("tandai kupon kedua harus sukses");
    let terbaca = Coupon::find(kupon.kupon.id).await?.expect("kupon harus ada");
    assert_eq!(terbaca.used_count, 2);

    Ok(())
}
