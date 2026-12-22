//! Command `certificates:render`: render PDF sertifikat yang menunggu di antrean.

use laravel::console::{Console, command};

use crate::adaptor::galat::ke_galat_framework;
use crate::modules::belajar::actions;

/// Render PDF sertifikat antrean (unggah, catat media, kirim email pemilik).
#[command("certificates:render")]
async fn render_sertifikat(
    /// Kode sertifikat tertentu; tanpa ini seluruh antrean dipindai.
    #[arg(long)]
    code: Option<String>,
    /// Jumlah maksimum sertifikat per putaran.
    #[arg(long, default_value_t = 10)]
    limit: u64,
    console: &mut Console,
) -> laravel::Result<()> {
    let jumlah = match code {
        Some(kode) => {
            let dirender = actions::render_sertifikat_kode(&kode)
                .await
                .map_err(ke_galat_framework)?;
            if dirender { 1 } else { 0 }
        }
        None => actions::render_sertifikat_tertunda(limit)
            .await
            .map_err(ke_galat_framework)?,
    };

    console.success(format!("{jumlah} sertifikat dirender."));

    Ok(())
}
