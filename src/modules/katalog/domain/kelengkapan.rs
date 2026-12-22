//! Checklist kelengkapan kursus ala Udemy. Murni: fakta dibaca lapisan
//! actions dari database, penilaian ada di sini.

use crate::kernel::kontrak::pemeriksa_tugas_kursus::HitunganTugas;

use super::kurikulum::JenisLecture;

/// Fakta detail dasar kursus.
#[derive(Clone, Debug, Default)]
pub struct FaktaKursus {
    pub judul: String,
    pub ringkasan: String,
    pub deskripsi: String,
    pub ada_kategori: bool,
    pub tingkat_terisi: bool,
    pub bahasa_terisi: bool,
    pub thumbnail_terisi: bool,
}

/// Fakta satu lecture untuk penilaian isi dan kuis.
#[derive(Clone, Copy, Debug, Default)]
pub struct FaktaLecture {
    pub jenis: JenisLecture,
    pub video_terisi: bool,
    pub isi_artikel_len: usize,
    pub material_terisi: bool,
    pub soal_terisi: bool,
}

/// Fakta kurikulum: hitungan section, ringkasan lecture, dan tugas dari modul
/// belajar (dipasok lewat kontrak `PemeriksaTugasKursus`).
#[derive(Clone, Debug, Default)]
pub struct FaktaKelengkapan {
    pub jumlah_section: u64,
    pub lectures: Vec<FaktaLecture>,
    pub tugas: HitunganTugas,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ItemKelengkapan {
    pub kunci: &'static str,
    pub label: &'static str,
    pub selesai: bool,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Kelengkapan {
    pub items: Vec<ItemKelengkapan>,
    pub siap: bool,
}

fn item(kunci: &'static str, label: &'static str, selesai: bool) -> ItemKelengkapan {
    ItemKelengkapan { kunci, label, selesai }
}

pub fn hitung_kelengkapan(fakta: &FaktaKursus, kurikulum: &FaktaKelengkapan) -> Kelengkapan {
    let detail_selesai = fakta.judul.trim().chars().count() >= 4
        && fakta.ringkasan.trim().chars().count() >= 10
        && fakta.ada_kategori
        && fakta.tingkat_terisi
        && fakta.bahasa_terisi
        && fakta.thumbnail_terisi;
    let deskripsi_selesai = fakta.deskripsi.trim().chars().count() >= 100;
    let kurikulum_selesai = kurikulum.jumlah_section > 0 && !kurikulum.lectures.is_empty();
    let isi_selesai = kurikulum.lectures.iter().any(|l| {
        (l.jenis == JenisLecture::Video && l.video_terisi)
            || (l.jenis == JenisLecture::Article && l.isi_artikel_len > 0)
            || (l.jenis == JenisLecture::File && l.material_terisi)
    });
    let kuis_selesai = kurikulum
        .lectures
        .iter()
        .any(|l| l.jenis == JenisLecture::Quiz && l.soal_terisi)
        || kurikulum.tugas.mcq_bermuat > 0;
    let tugas_selesai = kurikulum.tugas.esai + kurikulum.tugas.mcq_bermuat > 0;

    let items = vec![
        item(
            "detail",
            "Detail dasar: judul, ringkasan, kategori, tingkat, bahasa & thumbnail",
            detail_selesai,
        ),
        item(
            "description",
            "Deskripsi kursus minimal 100 karakter",
            deskripsi_selesai,
        ),
        item(
            "curriculum",
            "Kurikulum terisi: minimal 1 modul & 1 materi",
            kurikulum_selesai,
        ),
        item(
            "content",
            "Minimal satu materi berisi konten (video/artikel/file)",
            isi_selesai,
        ),
        item(
            "quiz",
            "Minimal satu kuis — tugas pilihan ganda juga dihitung sebagai kuis",
            kuis_selesai,
        ),
        item(
            "tugas",
            "Tugas/kuis latihan: minimal satu tugas esai atau pilihan ganda berisi soal",
            tugas_selesai,
        ),
    ];
    let siap = items.iter().all(|i| i.selesai);
    Kelengkapan { items, siap }
}
