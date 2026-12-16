//! Audit pola `update!` (2026-12-16): balasan ulasan mentor harus tertulis
//! di DB (baca ulang `reviews`), bukan hanya di struct memori.

use app::modules::identitas::models::User;
use app::modules::katalog::models::Course;
use app::modules::sosial::actions::{Pelaku, balas_ulasan, simpan_ulasan};
use app::modules::sosial::models::Review;
use laravel::db::Json;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn audit_update_sosial_balas_ulasan_tersimpan_di_db(_app: Application) -> laravel::Result<()> {
    let mentor = create!(User::factory() { password: "password", is_active: true }).await?;
    let siswa = create!(User::factory() { password: "password", is_active: true }).await?;
    let course = create!(Course {
        title: "Kursus Audit Sosial",
        slug: format!("audit-sosial-{}", mentor.id),
        summary: "Ringkasan audit",
        description: "Deskripsi audit",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        ..
    })
    .await?;

    let pelaku_siswa = Pelaku {
        user_id: siswa.id,
        admin: false,
        mentor: false,
    };
    let ulasan = simpan_ulasan(&pelaku_siswa, course.id, 5, Some("Sangat membantu"), true)
        .await
        .expect("simpan ulasan harus sukses");

    let pelaku_mentor = Pelaku {
        user_id: mentor.id,
        admin: false,
        mentor: true,
    };
    balas_ulasan(&pelaku_mentor, ulasan.ulasan.id, "Terima kasih atas ulasannya")
        .await
        .expect("balas ulasan harus sukses");

    let terbaca = Review::find(ulasan.ulasan.id).await?.expect("ulasan harus ada");
    assert_eq!(terbaca.mentor_reply, "Terima kasih atas ulasannya");
    assert!(terbaca.replied_at.is_some());

    Ok(())
}
