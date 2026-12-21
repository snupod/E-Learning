mod demo;
mod inspire;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();

    // Pencarian: reindex berkala sesuai pola modulnya (tanpa tumpang tindih).
    crate::modules::pencarian::jadwal::jadwalkan(schedule);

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
