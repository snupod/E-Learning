//! Perluas enum `users.role` dengan peran penulis artikel (`writer`) dan
//! pembuat kursus (`creator`). `.change()` mengganti definisi kolom penuh,
//! jadi default lama (`student`) ikut ditulis ulang.

use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table
                .enumeration("role", ["student", "mentor", "creator", "writer", "admin"])
                .default("student")
                .change();
        })
        .await
}
