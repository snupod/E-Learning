//! Mesin status kursus: transisi yang sah, status yang boleh diubah mentor,
//! dan aturan hapus oleh mentor. Murni; pesan galat meniru perilaku lama.

use crate::kernel::galat::{Galat, JenisGalat};

fn galat(jenis: JenisGalat, pesan: impl Into<String>) -> Galat {
    Galat::baru(jenis, pesan)
}

/// Status kursus (`courses.status`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StatusKursus {
    Draft,
    PendingReview,
    Published,
    Rejected,
    Archived,
}

impl StatusKursus {
    pub const SEMUA: [StatusKursus; 5] = [
        StatusKursus::Draft,
        StatusKursus::PendingReview,
        StatusKursus::Published,
        StatusKursus::Rejected,
        StatusKursus::Archived,
    ];

    pub fn as_str(&self) -> &'static str {
        match self {
            StatusKursus::Draft => "draft",
            StatusKursus::PendingReview => "pending_review",
            StatusKursus::Published => "published",
            StatusKursus::Rejected => "rejected",
            StatusKursus::Archived => "archived",
        }
    }

    pub fn dari_str(teks: &str) -> Option<StatusKursus> {
        StatusKursus::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }

    /// Status yang boleh diubah mentor secara langsung (alur revisi lama).
    pub fn bisa_diubah(self) -> bool {
        matches!(self, StatusKursus::Draft | StatusKursus::Rejected)
    }
}

/// Tingkat kesulitan kursus (`courses.difficulty`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TingkatKursus {
    Beginner,
    Intermediate,
    Advanced,
}

impl TingkatKursus {
    pub const SEMUA: [TingkatKursus; 3] = [
        TingkatKursus::Beginner,
        TingkatKursus::Intermediate,
        TingkatKursus::Advanced,
    ];

    pub fn as_str(&self) -> &'static str {
        match self {
            TingkatKursus::Beginner => "beginner",
            TingkatKursus::Intermediate => "intermediate",
            TingkatKursus::Advanced => "advanced",
        }
    }

    pub fn dari_str(teks: &str) -> Option<TingkatKursus> {
        TingkatKursus::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Bahasa kursus (`courses.language`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BahasaKursus {
    Id,
    En,
}

impl BahasaKursus {
    pub const SEMUA: [BahasaKursus; 2] = [BahasaKursus::Id, BahasaKursus::En];

    pub fn as_str(&self) -> &'static str {
        match self {
            BahasaKursus::Id => "id",
            BahasaKursus::En => "en",
        }
    }

    pub fn dari_str(teks: &str) -> Option<BahasaKursus> {
        BahasaKursus::SEMUA.into_iter().find(|s| s.as_str() == teks)
    }
}

/// Hasil satu transisi status: status baru, status sebelum arsip yang harus
/// disimpan, dan apakah catatan penolakan harus dikosongkan.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TransisiKursus {
    pub status: StatusKursus,
    pub status_sebelum_arsip: Option<StatusKursus>,
    pub hapus_catatan_penolakan: bool,
}

impl TransisiKursus {
    fn tetap(status: StatusKursus) -> TransisiKursus {
        TransisiKursus {
            status,
            status_sebelum_arsip: None,
            hapus_catatan_penolakan: false,
        }
    }
}

/// Ubah data dasar kursus. Kursus terbit yang diubah mentor pemilik kembali ke
/// antrean review; admin menyimpan langsung. `pending_review` boleh dilanjut
/// revisinya. Status lain selain draft/rejected/pending_review ditolak.
pub fn transisi_ubah(status: StatusKursus, admin: bool, pemilik: bool) -> Result<TransisiKursus, Galat> {
    match status {
        StatusKursus::Published if !admin && pemilik => Ok(TransisiKursus {
            status: StatusKursus::PendingReview,
            status_sebelum_arsip: None,
            hapus_catatan_penolakan: true,
        }),
        StatusKursus::Published | StatusKursus::PendingReview | StatusKursus::Draft | StatusKursus::Rejected => {
            Ok(TransisiKursus::tetap(status))
        }
        StatusKursus::Archived => Err(galat(
            JenisGalat::AturanBisnis,
            "Course sedang direview atau sudah terbit",
        )),
    }
}

/// Ubah kurikulum: efek yang sama pada `published`, tanpa penolakan status.
pub fn transisi_ubah_kurikulum(status: StatusKursus, admin: bool, pemilik: bool) -> TransisiKursus {
    if status == StatusKursus::Published && !admin && pemilik {
        TransisiKursus {
            status: StatusKursus::PendingReview,
            status_sebelum_arsip: None,
            hapus_catatan_penolakan: true,
        }
    } else {
        TransisiKursus::tetap(status)
    }
}

/// Ajukan review: hanya dari draft/rejected (kelengkapan diperiksa pemanggil
/// lewat domain kelengkapan sebelum transisi ini dipakai).
pub fn transisi_submit(status: StatusKursus) -> Result<TransisiKursus, Galat> {
    if status.bisa_diubah() {
        Ok(TransisiKursus {
            status: StatusKursus::PendingReview,
            status_sebelum_arsip: None,
            hapus_catatan_penolakan: true,
        })
    } else {
        Err(galat(
            JenisGalat::AturanBisnis,
            "Course sudah menunggu review atau terbit",
        ))
    }
}

pub fn transisi_approve(status: StatusKursus) -> Result<TransisiKursus, Galat> {
    if status == StatusKursus::PendingReview {
        Ok(TransisiKursus {
            status: StatusKursus::Published,
            status_sebelum_arsip: None,
            hapus_catatan_penolakan: true,
        })
    } else {
        Err(galat(JenisGalat::AturanBisnis, "Course tidak sedang menunggu review"))
    }
}

pub fn transisi_reject(status: StatusKursus) -> Result<TransisiKursus, Galat> {
    if status == StatusKursus::PendingReview {
        Ok(TransisiKursus::tetap(StatusKursus::Rejected))
    } else {
        Err(galat(JenisGalat::AturanBisnis, "Course tidak sedang menunggu review"))
    }
}

/// Tarik terbit oleh mentor: hanya dari published, kembali draft.
pub fn transisi_unpublish(status: StatusKursus) -> Result<TransisiKursus, Galat> {
    if status == StatusKursus::Published {
        Ok(TransisiKursus {
            status: StatusKursus::Draft,
            status_sebelum_arsip: None,
            hapus_catatan_penolakan: true,
        })
    } else {
        Err(galat(JenisGalat::AturanBisnis, "Course tidak terbit"))
    }
}

/// Arsipkan: status asal disimpan untuk unarchive. Pending review tidak boleh.
pub fn transisi_arsip(status: StatusKursus) -> Result<TransisiKursus, Galat> {
    match status {
        StatusKursus::Archived => Err(galat(JenisGalat::AturanBisnis, "Course sudah diarsip")),
        StatusKursus::PendingReview => Err(galat(
            JenisGalat::AturanBisnis,
            "Course dalam review, tunggu keputusan admin",
        )),
        asal => Ok(TransisiKursus {
            status: StatusKursus::Archived,
            status_sebelum_arsip: Some(asal),
            hapus_catatan_penolakan: false,
        }),
    }
}

/// Batalkan arsip: kembali ke status sebelum arsip; data lama tanpa status
/// asal tetapi sudah punya peserta dianggap published.
pub fn transisi_batal_arsip(
    status: StatusKursus,
    sebelum_arsip: Option<StatusKursus>,
    jumlah_siswa: i64,
) -> Result<TransisiKursus, Galat> {
    if status != StatusKursus::Archived {
        return Err(galat(JenisGalat::AturanBisnis, "Course tidak diarsip"));
    }
    let pulih = if sebelum_arsip == Some(StatusKursus::Published) || (sebelum_arsip.is_none() && jumlah_siswa > 0) {
        StatusKursus::Published
    } else {
        sebelum_arsip.unwrap_or(StatusKursus::Draft)
    };
    Ok(TransisiKursus {
        status: pulih,
        status_sebelum_arsip: None,
        hapus_catatan_penolakan: true,
    })
}

/// Syarat hapus oleh mentor: pending_review/arsip menunggu keputusan admin;
/// published yang sudah punya peserta tidak boleh dihapus.
pub fn boleh_hapus_sebagai_mentor(status: StatusKursus, jumlah_siswa: i64) -> Result<(), Galat> {
    if !status.bisa_diubah() && status != StatusKursus::Published {
        return Err(galat(
            JenisGalat::AturanBisnis,
            "Course dalam review, tunggu keputusan admin",
        ));
    }
    if status == StatusKursus::Published && jumlah_siswa > 0 {
        return Err(galat(
            JenisGalat::AturanBisnis,
            "Course dengan pendaftar tidak boleh dihapus",
        ));
    }
    Ok(())
}
