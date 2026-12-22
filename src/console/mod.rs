mod demo;
mod inspire;
mod sertifikat;

use laravel::config::Config;
use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule, config: &Config) {
    schedule.command("inspire").hourly();

    // Pencarian: reindex berkala sesuai pola modulnya (tanpa tumpang tindih).
    crate::modules::pencarian::jadwal::jadwalkan(schedule, config);

    // Pembayaran: pindai email invoice tertunda + rekonsiliasi pending
    // tiap 60 detik (paritas lama: 20 email / 50 rekonsiliasi per putaran).
    schedule
        .call(kirim_email_invoice_tertunda)
        .name("pembayaran-email-invoice")
        .every_minute()
        .without_overlapping();
    schedule
        .call(rekonsiliasi_pending)
        .name("pembayaran-rekonsiliasi")
        .every_minute()
        .without_overlapping();

    // Belajar: render antrean PDF sertifikat (unggah, media, email) tiap menit.
    schedule
        .call(render_sertifikat_tertunda)
        .name("belajar-sertifikat-render")
        .every_minute()
        .without_overlapping();
}

/// Satu putaran kirim email invoice yang jatuh tempo (gagal dicatat, jadwal
/// berikutnya mencoba lagi — actions idempoten di level baris).
async fn kirim_email_invoice_tertunda() -> laravel::Result<()> {
    if let Err(galat) = crate::modules::pembayaran::actions::kirim_email_invoice_tertunda(20).await {
        tracing::warn!(error = %galat, "kirim email invoice tertunda gagal");
    }
    Ok(())
}

/// Satu putaran rekonsiliasi pembayaran pending.
async fn rekonsiliasi_pending() -> laravel::Result<()> {
    if let Err(galat) = crate::modules::pembayaran::actions::rekonsiliasi_pending(50).await {
        tracing::warn!(error = %galat, "rekonsiliasi pembayaran pending gagal");
    }
    Ok(())
}

/// Satu putaran render antrean sertifikat.
async fn render_sertifikat_tertunda() -> laravel::Result<()> {
    if let Err(galat) = crate::modules::belajar::actions::render_sertifikat_tertunda(10).await {
        tracing::warn!(error = %galat, "render sertifikat tertunda gagal");
    }
    Ok(())
}
