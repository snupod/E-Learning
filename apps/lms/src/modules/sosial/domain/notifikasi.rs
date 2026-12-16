//! Jenis notifikasi resmi (hasil grep seluruh pemanggil lama di `apps/api`)
//! dan dedup penerima. Nilai tak dikenal jatuh ke `System`.

/// Jenis notifikasi tersimpan di kolom `notifications.type`.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum JenisNotifikasi {
    /// Pemanggil lama: enrollments (pesan selamat datang course).
    CourseWelcome,
    /// Pemanggil lama: enrollments (course selesai 100%).
    CourseCongrats,
    /// Pemanggil lama: announcements (fan-out ke peserta).
    Announcement,
    /// Pemanggil lama: discussions (thread baru ke mentor).
    DiscussionQuestion,
    /// Pemanggil lama: discussions (balasan ke penulis thread/mentor).
    DiscussionReply,
    /// Pemanggil lama: ratings (balasan mentor ke siswa).
    ReviewReply,
    /// Cadangan: nilai tak dikenal dari pemanggil mana pun.
    #[default]
    System,
}

impl JenisNotifikasi {
    pub const SEMUA: [JenisNotifikasi; 7] = [
        JenisNotifikasi::CourseWelcome,
        JenisNotifikasi::CourseCongrats,
        JenisNotifikasi::Announcement,
        JenisNotifikasi::DiscussionQuestion,
        JenisNotifikasi::DiscussionReply,
        JenisNotifikasi::ReviewReply,
        JenisNotifikasi::System,
    ];

    pub fn as_str(&self) -> &'static str {
        match self {
            JenisNotifikasi::CourseWelcome => "course_welcome",
            JenisNotifikasi::CourseCongrats => "course_congrats",
            JenisNotifikasi::Announcement => "announcement",
            JenisNotifikasi::DiscussionQuestion => "discussion_question",
            JenisNotifikasi::DiscussionReply => "discussion_reply",
            JenisNotifikasi::ReviewReply => "review_reply",
            JenisNotifikasi::System => "system",
        }
    }

    /// Teks bebas menjadi jenis resmi; tak dikenal menjadi `System`.
    pub fn dari_str_atau_system(teks: &str) -> JenisNotifikasi {
        JenisNotifikasi::SEMUA
            .into_iter()
            .find(|jenis| jenis.as_str() == teks)
            .unwrap_or(JenisNotifikasi::System)
    }
}

/// Dedup penerima dengan urutan kemunculan pertama dipertahankan;
/// id 0 dibuang (meniru `filter(Boolean)` + `Set` pada layanan lama).
pub fn dedup_penerima(kandidat: &[u64]) -> Vec<u64> {
    let mut hasil: Vec<u64> = Vec::new();
    for id in kandidat {
        if *id != 0 && !hasil.contains(id) {
            hasil.push(*id);
        }
    }
    hasil
}

/// Penerima notifikasi balasan diskusi: penulis thread dan mentor pemilik
/// course, selain penulis balasan sendiri, tanpa penerima ganda
/// (urutan: penulis thread lalu mentor, seperti himpunan lama).
pub fn target_balasan_diskusi(pelaku_id: u64, penulis_thread: u64, mentor_course: Option<u64>) -> Vec<u64> {
    let mut kandidat = vec![penulis_thread];
    if let Some(mentor) = mentor_course {
        kandidat.push(mentor);
    }
    dedup_penerima(&kandidat)
        .into_iter()
        .filter(|id| *id != pelaku_id)
        .collect()
}

/// Interval periksa stream SSE (polling basis data) dan ping keepalive
/// dalam detik, meniru irama layanan lama (ping 25 detik).
pub const PERIKSA_STREAM_DETIK: u64 = 2;
pub const PING_STREAM_DETIK: u64 = 25;

/// Benar bila sudah jatuh tempo ping sejak ping terakhir.
pub fn jatuh_tempo_ping(sejak_ping_terakhir: u64) -> bool {
    sejak_ping_terakhir >= PING_STREAM_DETIK
}
