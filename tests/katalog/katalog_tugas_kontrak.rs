//! Kontrak `PemeriksaTugasKursus`: tiruan lewat `app.swap_as` untuk unit
//! kelengkapan & duplikasi, plus integrasi bahwa tugas (beserta soal dan
//! penempatan) ikut tersalin dan checklist menghitungnya.

use std::sync::{Arc, Mutex};

use app::kernel::galat::Galat;
use app::kernel::kontrak::pemeriksa_tugas_kursus::{HitunganTugas, PemeriksaTugasKursus, PetaKurikulum};
use app::kernel::kontrak::penyimpan::MasaDepan;
use app::modules::belajar::actions::hitung_tugas_kursus;
use app::modules::belajar::models::{Assignment, AssignmentQuestion};
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::actions::{Pelaku, duplikat_kursus, kelengkapan_kursus};
use app::modules::katalog::models::{Course, Section, SubSection};
use laravel::db::Json;
use laravel::model::create;
use laravel::queue;
use laravel::testing::prelude::*;

/// Tiruan kontrak: hitungan dipasang test, salinan mencatat setiap panggilan.
#[derive(Default)]
struct PemeriksaUji {
    hitungan: Mutex<HitunganTugas>,
    salinan: Mutex<Vec<(u64, u64, PetaKurikulum)>>,
}

impl PemeriksaTugasKursus for PemeriksaUji {
    fn hitung_tugas<'a>(&'a self, _course_id: u64) -> MasaDepan<'a, Result<HitunganTugas, Galat>> {
        Box::pin(async move { Ok(*self.hitungan.lock().unwrap()) })
    }

    fn salin_tugas<'a>(&'a self, asal: u64, tujuan: u64, peta: &'a PetaKurikulum) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            self.salinan.lock().unwrap().push((asal, tujuan, peta.clone()));
            Ok(())
        })
    }
}

async fn pengguna(role: Role) -> laravel::Result<User> {
    create!(User::factory() { password: "password", is_active: true, role }).await
}

async fn kursus(mentor_id: u64, slug: &str) -> laravel::Result<Course> {
    create!(Course {
        title: "Kursus Kontrak Tugas",
        slug: slug.to_owned(),
        summary: "Ringkasan kontrak tugas",
        description: "Deskripsi kontrak tugas",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        mentor_id,
        category_id: None,
        ..
    })
    .await
}

fn pelaku(user_id: u64) -> Pelaku {
    Pelaku { user_id, admin: false }
}

#[laravel::test]
async fn alur_katalog_kelengkapan_memakai_hasil_kontrak_tugas(app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = pengguna(Role::Mentor).await?;
    let course = kursus(mentor.id, "kontrak-kelengkapan").await?;
    let pemeriksa = Arc::new(PemeriksaUji::default());
    *pemeriksa.hitungan.lock().unwrap() = HitunganTugas {
        esai: 1,
        mcq_bermuat: 1,
    };
    app.swap_as(Arc::clone(&pemeriksa) as Arc<dyn PemeriksaTugasKursus>);

    let hasil = kelengkapan_kursus(course.id, &pelaku(mentor.id)).await?;

    assert!(hasil.items.iter().find(|i| i.kunci == "tugas").unwrap().selesai);
    assert!(hasil.items.iter().find(|i| i.kunci == "quiz").unwrap().selesai);
    Ok(())
}

#[laravel::test]
async fn alur_katalog_kurikulum_duplikat_memanggil_kontrak_dengan_peta_kurikulum(
    app: Application,
) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = pengguna(Role::Mentor).await?;
    let course = kursus(mentor.id, "kontrak-duplikat").await?;
    let section = create!(Section {
        title: "Bab Satu",
        order: 0,
        course_id: course.id,
    })
    .await?;
    let sub = create!(SubSection {
        title: "Sub Satu",
        order: 0,
        course_id: course.id,
        section_id: section.id,
    })
    .await?;
    let pemeriksa = Arc::new(PemeriksaUji::default());
    app.swap_as(Arc::clone(&pemeriksa) as Arc<dyn PemeriksaTugasKursus>);

    let salinan = duplikat_kursus(&pelaku(mentor.id), course.id).await?;

    let panggilan = pemeriksa.salinan.lock().unwrap().clone();
    assert_eq!(panggilan.len(), 1);
    let (asal, tujuan, peta) = &panggilan[0];
    assert_eq!((*asal, *tujuan), (course.id, salinan.id));
    let section_baru = Section::query()
        .filter(Section::course_id.eq(salinan.id))
        .first()
        .await?
        .expect("bab salinan");
    let sub_baru = SubSection::query()
        .filter(SubSection::course_id.eq(salinan.id))
        .first()
        .await?
        .expect("sub-bab salinan");
    assert_eq!(peta.section_baru(section.id), Some(section_baru.id));
    assert_eq!(peta.sub_section_baru(sub.id), Some(sub_baru.id));
    assert_eq!(peta.section_baru(u64::MAX), None);
    Ok(())
}

#[laravel::test]
async fn alur_katalog_kurikulum_duplikat_menyalin_tugas_soal_dan_penempatan(_app: Application) -> laravel::Result<()> {
    let _queue = queue::fake();
    let mentor = pengguna(Role::Mentor).await?;
    let course = kursus(mentor.id, "salin-tugas").await?;
    let section = create!(Section {
        title: "Bab Satu",
        order: 0,
        course_id: course.id,
    })
    .await?;
    let sub = create!(SubSection {
        title: "Sub Satu",
        order: 0,
        course_id: course.id,
        section_id: section.id,
    })
    .await?;
    let tugas_mcq = create!(Assignment {
        course_id: course.id,
        mentor_id: mentor.id,
        sub_section_id: Some(sub.id),
        section_id: None,
        order: 2,
        title: "Latihan Pilihan Ganda",
        instructions: "Pilih jawaban yang benar",
        assignment_type: "mcq",
        is_preview: true,
        due_at: None,
        max_score: 90,
        pass_score: 60,
        max_attempts: 2,
        show_answers: true,
    })
    .await?;
    create!(AssignmentQuestion {
        assignment_id: tugas_mcq.id,
        prompt: "Soal pertama?",
        options: Some(Json(vec!["A".to_owned(), "B".to_owned()])),
        correct_index: Some(1),
        is_multi: false,
        correct_indexes: None,
        order: 0,
    })
    .await?;
    create!(Assignment {
        course_id: course.id,
        mentor_id: mentor.id,
        sub_section_id: None,
        section_id: Some(section.id),
        order: 1,
        title: "Esai Refleksi",
        instructions: "Tulis refleksi",
        assignment_type: "essay",
        is_preview: false,
        due_at: None,
        max_score: 100,
        pass_score: 70,
        max_attempts: 0,
        show_answers: false,
    })
    .await?;
    // MCQ tanpa soal tidak dihitung bermuatan.
    create!(Assignment {
        course_id: course.id,
        mentor_id: mentor.id,
        sub_section_id: None,
        section_id: None,
        order: 3,
        title: "MCQ Kosong",
        instructions: "Belum ada soal",
        assignment_type: "mcq",
        is_preview: false,
        due_at: None,
        max_score: 100,
        pass_score: 70,
        max_attempts: 1,
        show_answers: false,
    })
    .await?;

    let hitungan = hitung_tugas_kursus(course.id).await?;
    assert_eq!(
        hitungan,
        HitunganTugas {
            esai: 1,
            mcq_bermuat: 1
        }
    );

    let kelengkapan = kelengkapan_kursus(course.id, &pelaku(mentor.id)).await?;
    assert!(kelengkapan.items.iter().find(|i| i.kunci == "tugas").unwrap().selesai);
    assert!(kelengkapan.items.iter().find(|i| i.kunci == "quiz").unwrap().selesai);

    let salinan = duplikat_kursus(&pelaku(mentor.id), course.id).await?;
    let tugas_baru = Assignment::query()
        .filter(Assignment::course_id.eq(salinan.id))
        .order_by(Assignment::order)
        .order_by(Assignment::id)
        .get()
        .await?;
    assert_eq!(tugas_baru.len(), 3);
    let section_baru = Section::query()
        .filter(Section::course_id.eq(salinan.id))
        .first()
        .await?
        .expect("bab salinan");
    let sub_baru = SubSection::query()
        .filter(SubSection::course_id.eq(salinan.id))
        .first()
        .await?
        .expect("sub-bab salinan");
    let esai_baru = tugas_baru
        .iter()
        .find(|a| a.assignment_type == "essay")
        .expect("esai salinan");
    assert_eq!(esai_baru.section_id, Some(section_baru.id));
    assert_eq!(esai_baru.sub_section_id, None);
    let mcq_baru = tugas_baru
        .iter()
        .find(|a| a.title == "Latihan Pilihan Ganda")
        .expect("mcq salinan");
    assert_eq!(mcq_baru.sub_section_id, Some(sub_baru.id));
    assert_eq!(mcq_baru.section_id, None);
    assert_eq!(mcq_baru.max_score, 90);
    assert_eq!(mcq_baru.pass_score, 60);
    assert!(mcq_baru.is_preview);
    let soal_baru = AssignmentQuestion::query()
        .filter(AssignmentQuestion::assignment_id.eq(mcq_baru.id))
        .order_by(AssignmentQuestion::order)
        .get()
        .await?;
    assert_eq!(soal_baru.len(), 1);
    assert_eq!(soal_baru[0].prompt, "Soal pertama?");
    assert_eq!(soal_baru[0].correct_index, Some(1));
    Ok(())
}
