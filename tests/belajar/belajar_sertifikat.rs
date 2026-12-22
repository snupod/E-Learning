use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use app::kernel::galat::{Galat, JenisGalat};
use app::kernel::kontrak::penyimpan::{KepalaObjek, MasaDepan, Penyimpan, TautanPresign};
use app::modules::belajar::actions;
use app::modules::belajar::domain::{
    DataSertifikatPdf, LEASE_RENDER_MENIT, MAKS_PERCOBAAN_RENDER, boleh_klaim_render, boleh_terbit, format_kode,
    kode_valid, kunci_pdf_sertifikat, masih_bisa_render, normalisasi_kode, percobaan_berikutnya, render_pdf_sertifikat,
    samarkan_email,
};
use app::modules::belajar::models::{Certificate, MetaSertifikat};
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::Course;
use laravel::db::Json;
use laravel::mail::{self, Message};
use laravel::model::{create, update};
use laravel::testing::prelude::*;

#[test]
fn alur_belajar_sertifikat() {
    // Terbit -> kode -> klaim lease -> gagal sekali -> masih bisa render lagi.
    assert!(boleh_terbit(true, 4, 4, 100).is_ok());
    let kode = format_kode("ab12", "cd34");
    assert_eq!(kode, "LMS-AB12-CD34");
    assert!(kode_valid(&kode));
    assert!(boleh_klaim_render("processing", 0, false));
    let percobaan = percobaan_berikutnya(0);
    assert_eq!(percobaan, 1);
    assert!(masih_bisa_render(percobaan));
    assert_eq!(LEASE_RENDER_MENIT, 5);
    assert_eq!(MAKS_PERCOBAAN_RENDER, 5);
}

#[test]
fn sukses_belajar_sertifikat_kode_dan_email() {
    assert!(kode_valid("lms-ab12-cd34")); // huruf kecil dinormalisasi
    assert_eq!(normalisasi_kode(" lms-ab12-cd34 "), "LMS-AB12-CD34");
    assert_eq!(samarkan_email("budi.santoso@mail.id"), "bu***@mail.id");
    assert_eq!(samarkan_email("x@mail.id"), "x***@mail.id");
    assert!(boleh_klaim_render("processing", 4, false));
}

#[test]
fn sukses_belajar_sertifikat_pdf_dan_kunci() {
    let data = DataSertifikatPdf {
        kode: "LMS-AB12-CD34".to_owned(),
        nama_penerima: "Siswa (Uji)".to_owned(),
        judul_kursus: "Kursus Rust".to_owned(),
        nama_mentor: "Mentor Uji".to_owned(),
        peran_mentor: "Ketua Program".to_owned(),
        platform: "LMS Medroid".to_owned(),
        tanggal_terbit: "2026-12-22T03:00:00Z".to_owned(),
    };
    let pdf = render_pdf_sertifikat(&data);
    assert!(pdf.starts_with(b"%PDF-1.4"));
    assert!(pdf.ends_with(b"%%EOF\n"));
    let teks = String::from_utf8_lossy(&pdf).into_owned();
    assert!(teks.contains("Siswa \\(Uji\\)"));
    assert!(teks.contains("LMS-AB12-CD34"));
    assert!(teks.contains("Kursus Rust"));
    assert!(teks.contains("startxref"));
    assert_eq!(
        kunci_pdf_sertifikat(" lms-ab12-cd34 "),
        "certificates/LMS-AB12-CD34.pdf"
    );
}

#[test]
fn gagal_belajar_sertifikat_belum_selesai() {
    let pesan = "Selesaikan seluruh materi, kuis, dan tugas wajib sebelum mengambil sertifikat";
    assert_eq!(boleh_terbit(false, 4, 4, 100).unwrap_err().pesan, pesan);
    assert_eq!(boleh_terbit(true, 4, 3, 75).unwrap_err().pesan, pesan);
    assert_eq!(boleh_terbit(true, 0, 0, 0).unwrap_err().pesan, pesan);
    assert_eq!(boleh_terbit(true, 4, 4, 99).unwrap_err().pesan, pesan);
}

#[test]
fn gagal_belajar_sertifikat_format_kode() {
    assert!(!kode_valid("LMS-AB1-CD34"));
    assert!(!kode_valid("LMS-AB12-CD3!"));
    assert!(!kode_valid("CERT-AB12-CD34"));
    assert!(!kode_valid(""));
}

#[test]
fn peringatan_belajar_sertifikat_tanpa_peringatan() {
    // Lease masih aktif / sudah ready / percobaan habis: klaim ditolak tanpa galat.
    assert!(!boleh_klaim_render("processing", 0, true));
    assert!(!boleh_klaim_render("ready", 0, false));
    assert!(!boleh_klaim_render("processing", MAKS_PERCOBAAN_RENDER, false));
    assert!(!masih_bisa_render(MAKS_PERCOBAAN_RENDER));
    assert!(masih_bisa_render(MAKS_PERCOBAAN_RENDER - 1));
}

// ---------------------------------------------------------------------------
// Proses render: klaim antrean -> PDF -> unggah -> selesai -> media -> email
// ---------------------------------------------------------------------------

/// Tiruan kontrak penyimpan: unggahan ditampung di peta, bisa dipaksa gagal.
#[derive(Default)]
struct PenyimpanUji {
    unggahan: Mutex<HashMap<String, Vec<u8>>>,
    gagal_unggah: Mutex<bool>,
}

impl PenyimpanUji {
    fn isi(&self, key: &str) -> Option<Vec<u8>> {
        self.unggahan.lock().unwrap().get(key).cloned()
    }

    fn jumlah_unggahan(&self) -> usize {
        self.unggahan.lock().unwrap().len()
    }

    fn gagalkan_unggah(&self) {
        *self.gagal_unggah.lock().unwrap() = true;
    }
}

impl Penyimpan for PenyimpanUji {
    fn presign_upload<'a>(
        &'a self,
        key: &'a str,
        _mime: &'a str,
        _size_bytes: u64,
        ttl_detik: u64,
    ) -> MasaDepan<'a, Result<TautanPresign, Galat>> {
        Box::pin(async move {
            Ok(TautanPresign {
                url: format!("https://penyimpan-uji.invalid/{key}?X-Amz-Signature=ujiunggah"),
                kedaluwarsa_dtk: ttl_detik,
            })
        })
    }

    fn presign_download<'a>(&'a self, key: &'a str, ttl_detik: u64) -> MasaDepan<'a, Result<TautanPresign, Galat>> {
        Box::pin(async move {
            Ok(TautanPresign {
                url: format!("https://penyimpan-uji.invalid/{key}?X-Amz-Signature=ujiunduh"),
                kedaluwarsa_dtk: ttl_detik,
            })
        })
    }

    fn exists<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<bool, Galat>> {
        Box::pin(async move { Ok(self.isi(key).is_some()) })
    }

    fn head<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<Option<KepalaObjek>, Galat>> {
        Box::pin(async move {
            Ok(self.isi(key).map(|isi| KepalaObjek {
                ukuran_bytes: isi.len() as u64,
                mime: Some("application/pdf".to_owned()),
            }))
        })
    }

    fn ambil<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<Vec<u8>, Galat>> {
        Box::pin(async move {
            self.isi(key)
                .ok_or_else(|| Galat::baru(JenisGalat::TidakAda, "Objek uji tidak ada di penyimpan tiruan"))
        })
    }

    fn unggah<'a>(&'a self, key: &'a str, isi: &'a [u8]) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            if *self.gagal_unggah.lock().unwrap() {
                return Err(Galat::baru(JenisGalat::Sistem, "Penyimpanan uji dipaksa gagal"));
            }
            self.unggahan.lock().unwrap().insert(key.to_owned(), isi.to_vec());
            Ok(())
        })
    }
}

/// Pasang tiruan penyimpan pada aplikasi uji; mengembalikan pegangan untuk
/// memeriksa unggahan atau memaksa kegagalan.
fn pasang_penyimpan(app: &Application) -> Arc<PenyimpanUji> {
    let palsu = Arc::new(PenyimpanUji::default());
    app.swap_as(Arc::clone(&palsu) as Arc<dyn Penyimpan>);
    palsu
}

async fn pengguna(role: Role, nama: &str) -> laravel::Result<User> {
    create!(User::factory() {
        password: "password",
        is_active: true,
        role,
        name: nama.to_owned(),
    })
    .await
}

async fn kursus(mentor_id: u64, sufiks: &str) -> laravel::Result<Course> {
    create!(Course {
        title: format!("Kursus Sertifikat {sufiks}"),
        slug: format!("kursus-sertifikat-{sufiks}"),
        summary: "Ringkasan kursus sertifikat uji",
        description: "Deskripsi kursus sertifikat uji",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id,
        ..
    })
    .await
}

/// Sertifikat antrean render (status processing) dengan snapshot meta lengkap.
async fn sertifikat_antre(penerima: &User, mentor: &User, course: &Course, kode: &str) -> laravel::Result<Certificate> {
    let meta = MetaSertifikat {
        recipient_name: penerima.name.clone(),
        course_title: course.title.clone(),
        mentor_name: mentor.name.clone(),
        mentor_role: "Ketua Program".to_owned(),
        platform: "LMS Medroid".to_owned(),
        template: None,
    };
    create!(Certificate {
        code: kode.to_owned(),
        user_id: penerima.id,
        course_id: course.id,
        mentor_id: mentor.id,
        issued_at: laravel::now(),
        status: "processing".to_owned(),
        meta: Some(Json(meta)),
        ..
    })
    .await
}

#[laravel::test]
async fn sukses_belajar_sertifikat_render_unggah_media_email(app: Application) -> laravel::Result<()> {
    let penyimpan = pasang_penyimpan(&app);
    let mail = mail::fake();
    let mentor = pengguna(Role::Mentor, "Mentor Sertifikat").await?;
    let siswa = pengguna(Role::Student, "Siswa Sertifikat").await?;
    let course = kursus(mentor.id, "sukses").await?;
    let cert = sertifikat_antre(&siswa, &mentor, &course, "LMS-AB12-CD34").await?;

    let jumlah = actions::render_sertifikat_tertunda(10)
        .await
        .expect("render antrean harus sukses");
    assert_eq!(jumlah, 1);

    let key = kunci_pdf_sertifikat(&cert.code);
    let selesai = Certificate::find(cert.id).await?.expect("sertifikat tetap ada");
    assert_eq!(selesai.status, "ready");
    assert_eq!(selesai.pdf_key.as_deref(), Some(key.as_str()));
    assert!(selesai.lease_until.is_none());

    let pdf = penyimpan.isi(&key).expect("PDF harus terunggah");
    assert!(pdf.starts_with(b"%PDF-1.4"));
    assert!(pdf.ends_with(b"%%EOF\n"));

    app.assert_database_has(
        "media",
        json!({
            "key": key,
            "kind": "certificates",
            "mime": "application/pdf",
            "status": "ready",
            "owner_user_id": siswa.id,
            "course_id": course.id,
        }),
    )
    .await;
    mail.assert_sent_where::<Message>(|sent| sent.has_to(&siswa.email) && sent.subject().contains("LMS-AB12-CD34"));

    Ok(())
}

#[laravel::test]
async fn alur_belajar_sertifikat_render_sekali_saja(app: Application) -> laravel::Result<()> {
    let penyimpan = pasang_penyimpan(&app);
    let mail = mail::fake();
    let mentor = pengguna(Role::Mentor, "Mentor Sekali").await?;
    let siswa = pengguna(Role::Student, "Siswa Sekali").await?;
    let course = kursus(mentor.id, "sekali").await?;
    sertifikat_antre(&siswa, &mentor, &course, "LMS-EF56-GH78").await?;

    assert_eq!(
        actions::render_sertifikat_tertunda(10)
            .await
            .expect("render pertama sukses"),
        1
    );
    // Sudah ready: putaran berikutnya tidak mengklaim ulang.
    assert_eq!(
        actions::render_sertifikat_tertunda(10)
            .await
            .expect("render kedua sukses"),
        0
    );

    app.assert_database_count("media", 1).await;
    assert_eq!(penyimpan.jumlah_unggahan(), 1);
    mail.assert_sent_times::<Message>(1);

    Ok(())
}

#[laravel::test]
async fn gagal_belajar_sertifikat_unggah_gagal(app: Application) -> laravel::Result<()> {
    let penyimpan = pasang_penyimpan(&app);
    penyimpan.gagalkan_unggah();
    let mail = mail::fake();
    let mentor = pengguna(Role::Mentor, "Mentor Gagal").await?;
    let siswa = pengguna(Role::Student, "Siswa Gagal").await?;
    let course = kursus(mentor.id, "gagal").await?;
    let cert = sertifikat_antre(&siswa, &mentor, &course, "LMS-IJ90-KL12").await?;

    // Kegagalan satu baris dicatat lalu dilewati; putaran tetap selesai.
    let jumlah = actions::render_sertifikat_tertunda(10)
        .await
        .expect("putaran tetap sukses");
    assert_eq!(jumlah, 0);

    let baris = Certificate::find(cert.id).await?.expect("sertifikat tetap ada");
    assert_eq!(baris.status, "processing");
    assert!(baris.pdf_key.is_none());
    assert_eq!(baris.attempts, 1);

    app.assert_database_count("media", 0).await;
    mail.assert_nothing_sent();

    Ok(())
}

#[laravel::test]
async fn peringatan_belajar_sertifikat_lease_aktif(app: Application) -> laravel::Result<()> {
    let penyimpan = pasang_penyimpan(&app);
    let mail = mail::fake();
    let mentor = pengguna(Role::Mentor, "Mentor Lease").await?;
    let siswa = pengguna(Role::Student, "Siswa Lease").await?;
    let course = kursus(mentor.id, "lease").await?;
    let mut cert = sertifikat_antre(&siswa, &mentor, &course, "LMS-MN34-OP56").await?;
    let lease = Some(laravel::now().timestamp() + jiff::Span::new().minutes(LEASE_RENDER_MENIT));
    update!(cert { lease_until: lease }).await?;

    // Lease masih dipegang pekerja lain: tidak diklaim, tidak dirender.
    assert_eq!(actions::render_sertifikat_tertunda(10).await.expect("pindai sukses"), 0);

    let baris = Certificate::find(cert.id).await?.expect("sertifikat tetap ada");
    assert_eq!(baris.status, "processing");
    assert!(baris.pdf_key.is_none());
    assert_eq!(baris.attempts, 0);
    assert_eq!(penyimpan.jumlah_unggahan(), 0);
    mail.assert_nothing_sent();

    Ok(())
}
