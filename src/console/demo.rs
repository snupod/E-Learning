//! Command `demo:persiapan`, `demo:akun`, dan `demo:reset`: membungkus aksi [`crate::demo`].

use laravel::console::{Console, command};

/// Simpan keadaan database demo sekarang sebagai baseline yang dipulihkan saat logout.
#[command("demo:persiapan")]
async fn persiapan(
    /// Buat ulang baseline meskipun sudah ada.
    #[arg(long)]
    force: bool,
    console: &mut Console,
) -> laravel::Result<()> {
    let jumlah = crate::demo::siapkan(force).await?;

    console.success(format!("Baseline demo tersimpan untuk {jumlah} tabel."));

    Ok(())
}

/// Siapkan akun demo tiap peran supaya aplikasi yang dipulihkan bisa langsung dipakai masuk.
#[command("demo:akun")]
async fn akun(console: &mut Console) -> laravel::Result<()> {
    crate::demo::akun::siapkan().await?;

    for akun in crate::demo::akun::DAFTAR_AKUN {
        console.success(format!(
            "Akun demo {} siap: {} dengan sandi {}.",
            akun.peran.sebagai_str(),
            akun.email,
            crate::demo::akun::SANDI
        ));
    }

    Ok(())
}

/// Pulihkan database demo ke baseline: data kembali seperti keadaan awal.
#[command("demo:reset")]
async fn reset(console: &mut Console) -> laravel::Result<()> {
    crate::demo::pulihkan().await?;

    console.success("Data demo dikembalikan ke keadaan awal.");

    Ok(())
}
