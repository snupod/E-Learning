//! Jadwal sinkron berkala modul pencarian.
//!
//! Dipanggil `src/console/mod.rs` dengan `&Config` (context config belum ada di
//! dalam tugas jadwal), jadi interval dibaca dari section [`Pencarian`] yang
//! diteruskan, bukan dari env langsung. Bawaan satu jam; nilai di antara menit
//! dibulatkan ke ekspresi cron menit/jam.

use laravel::config::Config;
use laravel::schedule::Schedule;

use super::{actions, domain};
use crate::config::pencarian::Pencarian;

/// Daftarkan tugas sinkron berkala (reindex penuh) ke jadwal.
pub fn jadwalkan(schedule: &mut Schedule, config: &Config) {
    let pencarian = config.section::<Pencarian>();
    let menit = domain::interval_valid_ms(pencarian.sync_interval_ms) / 60_000;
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
