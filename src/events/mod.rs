use laravel::event::Event;

/// Kursus berubah (dibuat, diubah, dihapus, transisi status, atau counter).
/// Pendengar menyinkronkan satu kursus itu ke indeks pencarian.
#[derive(Event)]
pub struct KursusBerubah {
    pub course_id: u64,
}
