//! Halaman publik: slug resmi, konten bawaan sebagai konstanta domain (port dari
//! `pages.service.ts` lama), aturan tampil (baris DB kosong jatuh ke bawaan), dan validasi simpan.

use crate::kernel::galat::{Galat, JenisGalat};

/// Slug resmi yang boleh tampil (persis enum Zod lama `pageSlugSchema`).
pub const SLUG_RESMI: [&str; 3] = ["privasi", "ketentuan", "tentang-kami"];

/// Batas lama: judul `max(160)`, konten `max(200000)`.
pub const JUDUL_MAKS: usize = 160;
pub const KONTEN_MAKS: usize = 200_000;

/// Konten bawaan satu slug resmi, dipindahkan verbatim dari kode lama.
pub struct HalamanBawaan {
    pub slug: &'static str,
    pub judul: &'static str,
    pub konten: &'static str,
}

/// Halaman bawaan per slug resmi, seurutan dengan [`SLUG_RESMI`].
pub const HALAMAN_BAWAAN: [HalamanBawaan; 3] = [
    HalamanBawaan {
        slug: "privasi",
        judul: "Kebijakan Privasi",
        konten: r##"
      <h2>1. Informasi yang Kami Kumpulkan</h2>
      <p>Arjuna Insight mengumpulkan data identitas dasar akun (nama lengkap, alamat email, peran akun), riwayat pendaftaran kursus, progres belajar, catatan belajar pribadi, diskusi, serta hasil evaluasi kuis dan tugas untuk menyelenggarakan layanan pembelajaran daring secara andal.</p>
      <h2>2. Perlindungan Data &amp; Larangan Data Pasien Nyata</h2>
      <p>Pengguna dilarang mengunggah rekam medis pasien yang memuat identitas atau data kesehatan pribadi nyata pada forum diskusi, tugas, catatan belajar, maupun ruang kerja AI. Seluruh studi kasus pembelajaran wajib menggunakan data sintetis atau teranonimasi penuh sesuai prinsip pelindungan data pribadi.</p>
      <h2>3. Penggunaan &amp; Keamanan Informasi</h2>
      <p>Data Anda digunakan untuk mengelola akses pembelajaran, verifikasi OTP email, penerbitan sertifikat kelulusan terverifikasi, serta pemrosesan transaksi kursus yang sah. Kami menjaga keamanan token sesi dengan cookie HTTP-only serta tidak menjual data pengguna kepada pihak ketiga.</p>
      <h2>4. Hak Pengguna &amp; Kontak</h2>
      <p>Anda dapat memperbarui profil melalui menu akun atau menghubungi tim Arjuna Insight melalui halaman <a href="/hubungi-kami">Hubungi Kami</a> untuk permintaan akses maupun penghapusan data sesuai ketentuan peraturan perundang-undangan.</p>
    "##,
    },
    HalamanBawaan {
        slug: "ketentuan",
        judul: "Syarat dan Ketentuan",
        konten: r##"
      <h2>1. Ketentuan Umum Penggunaan</h2>
      <p>Dengan mendaftar dan menggunakan platform Arjuna Insight, Anda menyetujui untuk mematuhi seluruh ketentuan penggunaan akun peserta, etika pembelajaran, serta kebijakan keamanan platform.</p>
      <h2>2. Etika Forum Diskusi &amp; Integritas Akademik</h2>
      <p>Peserta wajib menjaga kesopanan dalam forum diskusi serta mengerjakan kuis dan tugas secara jujur. Dilarang menyebarluaskan materi berbayar, kunci jawaban, atau konten berhak cipta tanpa izin tertulis penyelenggara.</p>
      <h2>3. Kelulusan &amp; Sertifikat</h2>
      <p>Sertifikat kelulusan diterbitkan setelah peserta menyelesaikan seluruh materi wajib, memenuhi ambang nilai kuis, serta menyelesaikan tugas yang ditetapkan mentor. Keabsahan setiap sertifikat dapat diperiksa secara terbuka melalui halaman verifikasi kode sertifikat.</p>
      <h2>4. Transaksi &amp; Layanan Ekosistem</h2>
      <p>Pembelian akses kursus dan paket kredit atau langganan AI Tools diproses melalui kanal pembayaran resmi platform dengan riwayat invoice yang tercatat di akun masing-masing peserta.</p>
    "##,
    },
    HalamanBawaan {
        slug: "tentang-kami",
        judul: "Tentang Kami",
        konten: r##"
      <h2>Tentang Arjuna Insight</h2>
      <p>Arjuna Insight adalah platform pembelajaran terstruktur untuk profesional dan pengelola fasilitas kesehatan yang ingin memahami kecerdasan buatan (AI) dari fondasi praktis hingga penerapan yang bertanggung jawab pada mutu layanan, tata kelola data klinis, dan kesiapan akreditasi.</p>
      <h2>Pendekatan Pembelajaran</h2>
      <p>Program dirancang bertahap per modul dan unit dengan kombinasi materi bacaan, video, dokumen referensi, diskusi terpandu, evaluasi kuis, dan penugasan kasus klinis teranonimasi.</p>
      <h2>Ekosistem Terintegrasi</h2>
      <p>Selain ruang belajar Online Campus, Arjuna Insight terhubung dengan ekosistem layanan profesional kesehatan termasuk AI Tools kesehatan dan sistem rekam medis elektronik (e-RM).</p>
    "##,
    },
];

/// Konten bawaan untuk slug resmi; `None` bila slug tidak resmi.
pub fn bawaan(slug: &str) -> Option<&'static HalamanBawaan> {
    HALAMAN_BAWAAN.iter().find(|h| h.slug == slug)
}

/// Slug resmi?
pub fn slug_resmi(slug: &str) -> bool {
    SLUG_RESMI.contains(&slug)
}

/// Satu baris halaman dari basis data, bentuk murninya untuk lapisan domain.
#[derive(Clone, Debug, PartialEq)]
pub struct BarisHalaman {
    pub id: String,
    pub slug: String,
    pub judul: String,
    pub konten: String,
}

/// Hasil tampil satu halaman: baris DB bila ada dan terisi, selain itu bawaan.
#[derive(Clone, Debug, PartialEq)]
pub struct HalamanTampil {
    pub id: String,
    pub slug: String,
    pub judul: String,
    pub konten: String,
}

fn tampilkan(slug: &str, baris: Option<&BarisHalaman>) -> Option<HalamanTampil> {
    let fallback = bawaan(slug)?;
    Some(match baris {
        Some(baris) => HalamanTampil {
            id: baris.id.clone(),
            slug: slug.to_owned(),
            judul: if baris.judul.trim().is_empty() {
                fallback.judul.to_owned()
            } else {
                baris.judul.clone()
            },
            konten: if baris.konten.trim().is_empty() {
                bawaan_konten(fallback)
            } else {
                baris.konten.clone()
            },
        },
        None => HalamanTampil {
            id: format!("default-{slug}"),
            slug: slug.to_owned(),
            judul: fallback.judul.to_owned(),
            konten: bawaan_konten(fallback),
        },
    })
}

fn bawaan_konten(bawaan: &HalamanBawaan) -> String {
    bawaan.konten.trim().to_owned()
}

/// Selesaikan satu slug: baris DB bila ada, selain itu bawaan.
/// Judul/konten DB yang kosong setelah trim jatuh ke bawaan (perilaku lama).
/// `None` bila slug tidak resmi.
pub fn selesaikan(slug: &str, baris: Option<&BarisHalaman>) -> Option<HalamanTampil> {
    tampilkan(slug, baris)
}

/// Daftar admin lama: slug resmi berurutan, digabung dengan baris DB per slug.
/// Baris DB di luar slug resmi tidak tampil di daftar admin (perilaku lama).
pub fn gabung_admin(baris: &[BarisHalaman]) -> Vec<HalamanTampil> {
    SLUG_RESMI
        .iter()
        .map(|slug| tampilkan(slug, baris.iter().find(|b| b.slug == *slug)).expect("slug resmi selalu punya bawaan"))
        .collect()
}

/// Validasi simpan halaman (padanan `upsertPageSchema` lama).
pub fn validasi_simpan(slug: &str, judul: &str, konten: &str) -> Result<(), Galat> {
    if !slug_resmi(slug) {
        return Err(Galat::baru(JenisGalat::TidakValid, "Slug halaman tidak dikenal"));
    }
    let judul_terpangkas = judul.trim();
    if judul_terpangkas.is_empty() {
        return Err(Galat::baru(JenisGalat::TidakValid, "Judul wajib diisi"));
    }
    if judul_terpangkas.chars().count() > JUDUL_MAKS {
        return Err(Galat::baru(JenisGalat::TidakValid, "Judul maksimal 160 karakter"));
    }
    if konten.chars().count() > KONTEN_MAKS {
        return Err(Galat::baru(JenisGalat::TidakValid, "Konten maksimal 200000 karakter"));
    }
    Ok(())
}
