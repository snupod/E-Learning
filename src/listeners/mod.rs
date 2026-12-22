use laravel::event::{Event, listener};

use crate::adaptor::galat::ke_galat_framework;
use crate::events::KursusBerubah;
use crate::modules::pencarian::actions::sinkronkan_satu_kursus;

/// Sinkronkan satu kursus ke indeks pencarian setiap kali kursus berubah.
/// Kegagalan dikembalikan agar pemanggil background mencatatnya; reindex
/// berkala tetap menjadi jaring pengaman.
#[listener]
pub async fn sinkron_kursus_pencarian(event: Event<KursusBerubah>) -> laravel::Result<()> {
    sinkronkan_satu_kursus(event.course_id)
        .await
        .map_err(ke_galat_framework)
}
