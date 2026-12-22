//! Seeder modul katalog: kategori dan kursus contoh awal, aman dijalankan
//! ulang (lookup berdasarkan slug unik). Kursus contoh hanya dibuat bila ada
//! pengguna mentor (atau admin) sebagai pemiliknya; seeder tidak membuat
//! pengguna karena tabel users milik modul identitas.

use laravel::db::{Json, seeder};
use laravel::model::create;

use super::domain::slugify;
use super::models::{Category, Course, Lecture, Section};
use crate::modules::identitas::models::{Role, User};

const KATEGORI_AWAL: &[(&str, &str)] = &[
    ("Pemrograman", "Bahasa pemrograman dan rekayasa perangkat lunak"),
    ("Desain", "Desain grafis, UI/UX, dan ilustrasi"),
    ("Bisnis", "Kewirausahaan, pemasaran, dan manajemen"),
    ("Bahasa", "Belajar bahasa asing dan komunikasi"),
    ("Pengembangan Diri", "Keterampilan personal dan karier"),
];

/// Kursus contoh: slug, judul, ringkasan, deskripsi, harga, kategori, tingkat.
const KURSUS_AWAL: &[(&str, &str, &str, &str, i64, &str, &str)] = &[
    (
        "kontrak-integrasi",
        "Kontrak Integrasi",
        "Memahami kontrak antar modul dan integrasi layanan dalam arsitektur monolit modular.",
        "Kursus ini membahas cara merancang kontrak antar modul yang murni, mengapa arah dependensi dijaga satu jalur, dan bagaimana kontrak kernel dipakai untuk menghubungkan modul tanpa impor silang.",
        0,
        "Pemrograman",
        "intermediate",
    ),
    (
        "dasar-ui-ux-pemula",
        "Dasar UI/UX untuk Pemula",
        "Prinsip tata letak, tipografi, warna, dan alur pengguna untuk mulai mendesain antarmuka.",
        "Mulai dari prinsip dasar desain antarmuka: hierarki visual, tata letak responsif, pemilihan warna dan tipografi, sampai menyusun alur pengguna sederhana yang mudah diuji.",
        149000,
        "Desain",
        "beginner",
    ),
    (
        "membangun-bisnis-online",
        "Membangun Bisnis Online",
        "Langkah praktis merintis, memasarkan, dan mengelola bisnis digital dari nol.",
        "Dari memilih ide produk, menyiapkan kanal penjualan, memasarkan secara organik, sampai menghitung margin dan mengelola operasional harian bisnis online.",
        99000,
        "Bisnis",
        "beginner",
    ),
];

#[seeder]
pub async fn katalog() -> laravel::Result<()> {
    for (name, description) in KATEGORI_AWAL {
        let slug = slugify(name);
        Category::first_or_create(
            Category::slug.eq(&slug),
            create!(Category {
                name: *name,
                slug: slug.clone(),
                description: *description,
                ..
            }),
        )
        .await?;
    }

    // Pemilik kursus contoh: mentor pertama, jatuh ke admin pertama.
    let pemilik = match User::query()
        .filter(User::role.eq(Role::Mentor))
        .order_by(User::id)
        .first()
        .await?
    {
        Some(mentor) => Some(mentor),
        None => {
            User::query()
                .filter(User::role.eq(Role::Admin))
                .order_by(User::id)
                .first()
                .await?
        }
    };
    let Some(pemilik) = pemilik else {
        tracing::info!("seeder katalog: belum ada mentor/admin; kursus contoh dilewati");
        return Ok(());
    };

    for (slug, judul, ringkasan, deskripsi, harga, kategori, tingkat) in KURSUS_AWAL {
        if Course::query().filter(Course::slug.eq(*slug)).exists().await? {
            continue;
        }
        let category_id = Category::first_where(Category::slug.eq(slugify(kategori)))
            .await?
            .map(|k| k.id);
        let kursus = create!(Course {
            title: *judul,
            slug: *slug,
            summary: *ringkasan,
            description: *deskripsi,
            price: *harga,
            difficulty: *tingkat,
            language: "id",
            learnings: Json(Vec::<String>::new()),
            requirements: Json(Vec::<String>::new()),
            status: "published",
            mentor_id: pemilik.id,
            category_id,
            ..
        })
        .await?;
        let bab = create!(Section {
            title: "Pengantar",
            order: 0,
            course_id: kursus.id,
        })
        .await?;
        create!(Lecture {
            title: "Selamat datang",
            lecture_type: "article",
            content_body: Some(format!(
                "Selamat datang di kursus \"{judul}\". Materi ini disusun bertahap; tandai tiap materi selesai agar progresmu tercatat."
            )),
            order: 0,
            course_id: kursus.id,
            section_id: bab.id,
            ..
        })
        .await?;
        create!(Lecture {
            title: "Ringkasan materi",
            lecture_type: "article",
            content_body: Some(format!("Ringkasan singkat: {ringkasan}")),
            order: 1,
            course_id: kursus.id,
            section_id: bab.id,
            ..
        })
        .await?;
    }
    Ok(())
}
