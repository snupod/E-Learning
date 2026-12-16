//! Seeder modul katalog: kategori contoh awal, aman dijalankan ulang
//! (lookup berdasarkan slug unik).

use laravel::db::seeder;
use laravel::model::create;

use super::domain::slugify;
use super::models::Category;

const KATEGORI_AWAL: &[(&str, &str)] = &[
    ("Pemrograman", "Bahasa pemrograman dan rekayasa perangkat lunak"),
    ("Desain", "Desain grafis, UI/UX, dan ilustrasi"),
    ("Bisnis", "Kewirausahaan, pemasaran, dan manajemen"),
    ("Bahasa", "Belajar bahasa asing dan komunikasi"),
    ("Pengembangan Diri", "Keterampilan personal dan karier"),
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
    Ok(())
}
