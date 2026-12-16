//! Jadwal sinkron berkala modul pencarian.
//!
//! Belum terdaftar ke jadwal utama: integrator memanggil [`jadwalkan`]
//! dari `src/console/mod.rs` (lihat CATATAN/2026-12-16-pencarian.md).
//! Interval mengikuti env `ES_SYNC_INTERVAL_MS` (bawaan satu jam);
//! nilai di antara menit dibulatkan ke ekspresi cron menit/jam.

use laravel::schedule::Schedule;

use super::actions;

/// Daftarkan tugas sinkron berkala (reindex penuh) ke jadwal.
pub fn jadwalkan(schedule: &mut Schedule) {
    let menit = actions::interval_sinkron_ms() / 60_000;
    let tugas = schedule.call(actions::sinkronkan_berkala);
    tugas.name("pencarian-sinkron");
    if menit <= 1 {
        tugas.every_minute();
    } else if menit < 60 {
        tugas.cron(format!("*/{menit} * * * *"));
    } else if menit == 60 {
        tugas.hourly();
    } else if menit.is_multiple_of(60) {
        tugas.cron(format!("0 */{} * * *", menit / 60));
    } else {
        tugas.hourly();
    }
    tugas.without_overlapping();
}
