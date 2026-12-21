use laravel::console::{Console, command};

use crate::demo;

/// Ambil baseline data demo dari isi database saat ini (ganti snapshot lama).
#[command("demo:snapshot")]
async fn snapshot(console: &mut Console) -> laravel::Result<()> {
    demo::ambil_snapshot().await?;
    console.success("Baseline demo tersimpan.");
    Ok(())
}

/// Pulihkan data ke baseline demo sekarang juga (biasanya otomatis saat logout).
#[command("demo:reset")]
async fn reset(console: &mut Console) -> laravel::Result<()> {
    demo::pulihkan().await?;
    console.success("Data demo dipulihkan ke baseline.");
    Ok(())
}
