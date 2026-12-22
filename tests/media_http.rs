//! Feature test HTTP modul media: presign-upload, complete, playback
//! terotorisasi, dan raw publik. Penyimpanan diganti tiruan lewat
//! `app.swap_as` (kontrak `dyn Penyimpan`) — tidak ada network MinIO di
//! test reguler; roundtrip MinIO lokal hidup hanya pada test `#[ignore]`.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use app::kernel::galat::{Galat, JenisGalat};
use app::kernel::kontrak::penyimpan::{KepalaObjek, MasaDepan, Penyimpan, TautanPresign};
use app::modules::belajar::models::Enrollment;
use app::modules::identitas::models::{Role, User};
use app::modules::katalog::models::{Category, Course, Lecture, Section};
use app::modules::media::models::{JenisMedia, Media, StatusMedia};
use laravel::db::Json;
use laravel::http::client;
use laravel::model::create;
use laravel::storage::Bytes;
use laravel::testing::prelude::*;

/// Tiruan kontrak penyimpan: presign offline berpola tetap, `head`
/// diatur test (`None` = objek belum ada), `ambil` dari peta isi.
/// Presign bisa dipaksa gagal untuk awalan key tertentu (uji key asing).
#[derive(Default)]
struct PenyimpanUji {
    kepala: Mutex<Option<KepalaObjek>>,
    objek: Mutex<HashMap<String, Vec<u8>>>,
    gagal_presign: Mutex<Vec<String>>,
}

impl PenyimpanUji {
    fn atur_kepala(&self, kepala: Option<KepalaObjek>) {
        *self.kepala.lock().unwrap() = kepala;
    }

    fn taruh_objek(&self, key: &str, isi: &[u8]) {
        self.objek.lock().unwrap().insert(key.to_owned(), isi.to_vec());
    }

    fn gagalkan_presign(&self, awalan: &str) {
        self.gagal_presign.lock().unwrap().push(awalan.to_owned());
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
            if self
                .gagal_presign
                .lock()
                .unwrap()
                .iter()
                .any(|awalan| key.starts_with(awalan.as_str()))
            {
                return Err(Galat::baru(JenisGalat::Sistem, "Presign uji dipaksa gagal"));
            }
            Ok(TautanPresign {
                url: format!("https://penyimpan-uji.invalid/{key}?X-Amz-Signature=ujiunduh"),
                kedaluwarsa_dtk: ttl_detik,
            })
        })
    }

    fn exists<'a>(&'a self, _key: &'a str) -> MasaDepan<'a, Result<bool, Galat>> {
        Box::pin(async move { Ok(self.kepala.lock().unwrap().is_some()) })
    }

    fn head<'a>(&'a self, _key: &'a str) -> MasaDepan<'a, Result<Option<KepalaObjek>, Galat>> {
        Box::pin(async move { Ok(self.kepala.lock().unwrap().clone()) })
    }

    fn ambil<'a>(&'a self, key: &'a str) -> MasaDepan<'a, Result<Vec<u8>, Galat>> {
        Box::pin(async move {
            self.objek
                .lock()
                .unwrap()
                .get(key)
                .cloned()
                .ok_or_else(|| Galat::baru(JenisGalat::TidakAda, "Objek uji tidak ada di penyimpan tiruan"))
        })
    }

    fn unggah<'a>(&'a self, key: &'a str, isi: &'a [u8]) -> MasaDepan<'a, Result<(), Galat>> {
        Box::pin(async move {
            self.objek.lock().unwrap().insert(key.to_owned(), isi.to_vec());
            Ok(())
        })
    }
}

/// Pasang tiruan penyimpan pada aplikasi uji; mengembalikan pegangan
/// `Arc` untuk mengatur perilaku head/isi dari test.
fn pasang_penyimpan_uji(app: &Application) -> Arc<PenyimpanUji> {
    let palsu = Arc::new(PenyimpanUji::default());
    app.swap_as(Arc::clone(&palsu) as Arc<dyn Penyimpan>);
    palsu
}

async fn pengguna(role: Role) -> laravel::Result<User> {
    create!(User::factory() { password: "password", is_active: true, role }).await
}

async fn kursus(mentor_id: u64, sufiks: &str) -> laravel::Result<Course> {
    create!(Course {
        title: "Kursus Media Uji",
        slug: format!("kursus-media-uji-{sufiks}"),
        summary: "Ringkasan kursus media uji",
        description: "Deskripsi kursus media uji",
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

async fn baris_media(
    key: &str,
    kind: JenisMedia,
    mime: &str,
    owner: u64,
    course_id: Option<u64>,
) -> laravel::Result<Media> {
    create!(Media {
        key: key.to_owned(),
        kind,
        mime: mime.to_owned(),
        size_bytes: 1024,
        owner_user_id: Some(owner),
        course_id,
        status: StatusMedia::Ready,
        ..
    })
    .await
}

#[laravel::test]
async fn presign_avatar_siswa_berhasil_dan_tamu_ditolak(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let siswa = pengguna(Role::Student).await?;

    // Tamu tanpa sesi: gerbang Authenticate modul.
    app.post("/api/media/presign-upload")
        .json(json!({ "kind": "avatar", "filename": "foto.png", "content_type": "image/png", "size": 1024 }))
        .await
        .assert_status(401);

    let respon = app
        .post("/api/media/presign-upload")
        .acting_as(&siswa)
        .json(json!({ "kind": "avatar", "filename": "foto.png", "content_type": "image/png", "size": 1024 }))
        .await;
    respon
        .assert_ok()
        .assert_json_path("kind", "avatar")
        .assert_json_path("expires_in", 900);

    let body: serde_json::Value = respon.json();
    let key = body["key"].as_str().expect("presign wajib membawa key").to_owned();
    assert!(key.starts_with("avatar/"), "key avatar tak berpola: {key}");
    assert!(
        body["url"]
            .as_str()
            .is_some_and(|url| url.contains("X-Amz-Signature=ujiunggah")),
        "url presign harus dari tiruan: {body}"
    );
    app.assert_database_has(
        "media",
        json!({ "key": key, "kind": "avatar", "status": "pending", "owner_user_id": siswa.id }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn presign_video_siswa_ditolak_mentor_berhasil(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let siswa = pengguna(Role::Student).await?;
    let mentor = pengguna(Role::Mentor).await?;

    // Siswa hanya boleh avatar|attachment (kebijakan domain).
    app.post("/api/media/presign-upload")
        .acting_as(&siswa)
        .json(json!({ "kind": "video", "filename": "pelajaran.mp4", "content_type": "video/mp4", "size": 4096 }))
        .await
        .assert_status(403);
    app.assert_database_count("media", 0).await;

    let respon = app
        .post("/api/media/presign-upload")
        .acting_as(&mentor)
        .json(json!({ "kind": "video", "filename": "pelajaran.mp4", "content_type": "video/mp4", "size": 4096 }))
        .await;
    respon.assert_ok().assert_json_path("kind", "video");
    let body: serde_json::Value = respon.json();
    let key = body["key"]
        .as_str()
        .expect("presign mentor wajib membawa key")
        .to_owned();
    assert!(key.starts_with("video/"), "key video tak berpola: {key}");

    Ok(())
}

#[laravel::test]
async fn complete_tanpa_objek_404_lalu_berhasil_ready(app: Application) -> laravel::Result<()> {
    let palsu = pasang_penyimpan_uji(&app);
    let siswa = pengguna(Role::Student).await?;
    let orang_lain = pengguna(Role::Student).await?;

    let presign = app
        .post("/api/media/presign-upload")
        .acting_as(&siswa)
        .json(json!({ "kind": "avatar", "filename": "foto.png", "content_type": "image/png", "size": 2048 }))
        .await;
    presign.assert_ok();
    let body: serde_json::Value = presign.json();
    let key = body["key"].as_str().expect("presign wajib membawa key").to_owned();

    // Bukan pemilik: complete ditolak sebelum head dilihat.
    app.post("/api/media/complete")
        .acting_as(&orang_lain)
        .json(json!({ "key": key }))
        .await
        .assert_status(403);

    // Objek belum ada di penyimpanan (head None) -> 404, baris tetap pending.
    app.post("/api/media/complete")
        .acting_as(&siswa)
        .json(json!({ "key": key }))
        .await
        .assert_status(404);
    app.assert_database_has("media", json!({ "key": key, "status": "pending" }))
        .await;

    // Objek muncul dengan ukuran nyata -> ready memakai ukuran head.
    palsu.atur_kepala(Some(KepalaObjek {
        ukuran_bytes: 2048,
        mime: Some("image/png".to_owned()),
    }));
    let selesai = app
        .post("/api/media/complete")
        .acting_as(&siswa)
        .json(json!({ "key": key }))
        .await;
    selesai
        .assert_ok()
        .assert_json_path("status", "ready")
        .assert_json_path("size_bytes", 2048);
    app.assert_database_has("media", json!({ "key": key, "status": "ready", "size_bytes": 2048 }))
        .await;

    Ok(())
}

#[laravel::test]
async fn playback_avatar_oleh_pengguna_masuk_tamu_401(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let siswa = pengguna(Role::Student).await?;
    baris_media(
        "avatar/foto-publik.png",
        JenisMedia::Avatar,
        "image/png",
        mentor.id,
        None,
    )
    .await?;

    let respon = app
        .get("/api/media/playback?key=avatar/foto-publik.png")
        .acting_as(&siswa)
        .await;
    respon.assert_ok().assert_json_path("key", "avatar/foto-publik.png");
    let body: serde_json::Value = respon.json();
    assert!(
        body["url"]
            .as_str()
            .is_some_and(|url| url.contains("X-Amz-Signature=ujiunduh")),
        "url playback harus dari tiruan: {body}"
    );

    // Playback tetap di belakang Authenticate; hanya raw yang publik.
    app.get("/api/media/playback?key=avatar/foto-publik.png")
        .await
        .assert_status(401);

    Ok(())
}

#[laravel::test]
async fn playback_video_peserta_vs_non_peserta(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let peserta = pengguna(Role::Student).await?;
    let non_peserta = pengguna(Role::Student).await?;
    let kursus = kursus(mentor.id, "video").await?;
    create!(Enrollment {
        user_id: peserta.id,
        course_id: kursus.id,
        ..
    })
    .await?;
    baris_media(
        "video/pelajaran-uji.mp4",
        JenisMedia::Video,
        "video/mp4",
        mentor.id,
        Some(kursus.id),
    )
    .await?;

    app.get("/api/media/playback?key=video/pelajaran-uji.mp4")
        .acting_as(&peserta)
        .await
        .assert_ok();
    app.get("/api/media/playback?key=video/pelajaran-uji.mp4")
        .acting_as(&non_peserta)
        .await
        .assert_status(403);
    // Pemilik course juga boleh.
    app.get("/api/media/playback?key=video/pelajaran-uji.mp4")
        .acting_as(&mentor)
        .await
        .assert_ok();

    // Cabang promo: key == promo_video_key course published -> non-peserta boleh.
    let kursus_promo = create!(Course {
        title: "Kursus Media Promo",
        slug: "kursus-media-promo-uji",
        summary: "Ringkasan kursus promo uji",
        description: "Deskripsi kursus promo uji",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        promo_video_key: "video/promo-uji.mp4".to_owned(),
        mentor_id: mentor.id,
        ..
    })
    .await?;
    baris_media(
        "video/promo-uji.mp4",
        JenisMedia::Video,
        "video/mp4",
        mentor.id,
        Some(kursus_promo.id),
    )
    .await?;
    app.get("/api/media/playback?key=video/promo-uji.mp4")
        .acting_as(&non_peserta)
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn playback_attachment_pemilik_vs_orang_lain(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let pemilik = pengguna(Role::Student).await?;
    let orang_lain = pengguna(Role::Student).await?;
    let kursus = kursus(mentor.id, "lampiran").await?;
    baris_media(
        "attachment/tugas-uji.pdf",
        JenisMedia::Attachment,
        "application/pdf",
        pemilik.id,
        Some(kursus.id),
    )
    .await?;

    app.get("/api/media/playback?key=attachment/tugas-uji.pdf")
        .acting_as(&pemilik)
        .await
        .assert_ok();
    app.get("/api/media/playback?key=attachment/tugas-uji.pdf")
        .acting_as(&orang_lain)
        .await
        .assert_status(403);
    // Mentor pemilik course ikut boleh (matriks domain).
    app.get("/api/media/playback?key=attachment/tugas-uji.pdf")
        .acting_as(&mentor)
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn raw_avatar_publik_tanpa_login_dan_prefix_asing_422(app: Application) -> laravel::Result<()> {
    let palsu = pasang_penyimpan_uji(&app);
    palsu.taruh_objek("avatar/foto-raw.png", b"isi-gambar-uji");

    let respon = app.get("/api/media/raw/avatar/foto-raw.png").await;
    respon
        .assert_ok()
        .assert_header("content-type", "image/png")
        .assert_header("cache-control", "public, max-age=604800");
    assert_eq!(respon.text(), "isi-gambar-uji");

    // Prefix di luar whitelist raw publik ditolak validasi domain.
    app.get("/api/media/raw/video/pelajaran.mp4").await.assert_status(422);

    Ok(())
}

fn tautan_uji(key: &str) -> String {
    format!("https://penyimpan-uji.invalid/{key}?X-Amz-Signature=ujiunduh")
}

/// Halaman katalog mengisi URL dari key lewat kontrak penyimpan: kartu
/// (beranda, daftar/builder mentor) memuat `thumbnailUrl`, detail memuat
/// thumbnail + promo video, dan API JSON memuat versi snake_case-nya.
#[laravel::test]
async fn sukses_tautan_media_di_halaman_dan_api_katalog(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let kategori = create!(Category {
        name: "Kategori Tautan",
        slug: format!("kategori-tautan-{}", mentor.id),
        description: "Kategori uji tautan media",
    })
    .await?;
    let slug = format!("kursus-tautan-uji-{}", mentor.id);
    let kursus = create!(Course {
        title: "Kursus Tautan Uji",
        slug: slug.clone(),
        summary: "Ringkasan kursus tautan uji",
        description: "Deskripsi kursus tautan uji halaman katalog.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: Some(kategori.id),
        thumbnail_key: "thumbnail/kursus-uji.png".to_owned(),
        promo_video_key: "video/promo-uji.mp4".to_owned(),
        featured: true,
        ..
    })
    .await?;
    let thumbnail = tautan_uji("thumbnail/kursus-uji.png");
    let promo = tautan_uji("video/promo-uji.mp4");

    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/Home")
        .first("featured", |kartu| {
            kartu.equals("thumbnailUrl", thumbnail.clone()).etc()
        })
        .etc();

    app.get(format!("/courses/{slug}"))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CourseDetail")
        .equals("course.thumbnailUrl", thumbnail.clone())
        .equals("course.promoVideoUrl", promo.clone());

    app.get("/mentor/kursus")
        .acting_as(&mentor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Mentor/Kursus")
        .first("courses", |kartu| kartu.equals("thumbnailUrl", thumbnail.clone()).etc())
        .etc();

    app.get(format!("/mentor/courses/{}", kursus.id))
        .acting_as(&mentor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Mentor/KursusBuilder")
        .equals("course.thumbnailUrl", thumbnail.clone())
        .equals("course.promoVideoUrl", promo.clone());

    app.get("/api/courses")
        .await
        .assert_ok()
        .assert_json_path("data.0.thumbnail_url", thumbnail.clone());
    app.get(format!("/api/courses/{slug}"))
        .await
        .assert_ok()
        .assert_json_path("course.thumbnail_url", thumbnail)
        .assert_json_path("course.promo_video_url", promo);

    Ok(())
}

/// Key kosong tidak dipresign dan key yang presign-nya gagal (asing) menjadi
/// `None`; halaman tetap tampil tanpa galat.
#[laravel::test]
async fn peringatan_key_media_kosong_atau_gagal_presign_jadi_none(app: Application) -> laravel::Result<()> {
    let palsu = pasang_penyimpan_uji(&app);
    palsu.gagalkan_presign("asing/");
    let mentor = pengguna(Role::Mentor).await?;
    let slug = format!("kursus-key-asing-{}", mentor.id);
    create!(Course {
        title: "Kursus Key Asing Uji",
        slug: slug.clone(),
        summary: "Ringkasan kursus key asing uji",
        description: "Deskripsi kursus key asing uji halaman katalog.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: None,
        thumbnail_key: String::new(),
        promo_video_key: "asing/promo.mp4".to_owned(),
        ..
    })
    .await?;

    app.get(format!("/courses/{slug}"))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CourseDetail")
        .equals("course.thumbnailUrl", None::<String>)
        .equals("course.promoVideoUrl", None::<String>);

    Ok(())
}

/// Halaman Learn mempresign video dan berkas materi lecture lewat kontrak
/// penyimpan, sama seperti thumbnail kursus.
#[laravel::test]
async fn sukses_tautan_video_dan_materi_lecture_di_halaman_learn(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let siswa = pengguna(Role::Student).await?;
    let kursus = create!(Course {
        title: "Kursus Learn Media Uji",
        slug: format!("kursus-learn-media-uji-{}", mentor.id),
        summary: "Ringkasan kursus learn media uji",
        description: "Deskripsi kursus learn media uji halaman belajar.",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "published",
        mentor_id: mentor.id,
        category_id: None,
        thumbnail_key: "thumbnail/learn-uji.png".to_owned(),
        ..
    })
    .await?;
    let bab = create!(Section {
        title: "Bab Media",
        order: 0,
        course_id: kursus.id,
        ..
    })
    .await?;
    create!(Lecture {
        title: "Video dan Modul",
        lecture_type: "video",
        video_key: "video/learn-uji.mp4".to_owned(),
        material_key: "material/learn-uji.pdf".to_owned(),
        material_name: Some("Modul Uji".to_owned()),
        order: 0,
        course_id: kursus.id,
        section_id: bab.id,
        sub_section_id: None,
        ..
    })
    .await?;
    create!(Enrollment {
        user_id: siswa.id,
        course_id: kursus.id,
        ..
    })
    .await?;

    app.get(format!("/belajar/{}", kursus.id))
        .acting_as(&siswa)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Belajar/Learn")
        .equals("course.thumbnail_url", tautan_uji("thumbnail/learn-uji.png"))
        .equals("lecture.video_url", tautan_uji("video/learn-uji.mp4"))
        .equals("lecture.material_url", tautan_uji("material/learn-uji.pdf"));

    Ok(())
}

/// Network: butuh MinIO lokal di 127.0.0.1:9000 dengan bucket `lms-media`
/// (pola `tests/media/presign_minio.rs`). Presign HTTP nyata -> PUT ->
/// complete (head nyata) -> playback.
#[laravel::test]
#[ignore = "butuh MinIO lokal 127.0.0.1:9000 (bucket lms-media); jalankan: cargo test --test media_http -- --ignored roundtrip_minio_lokal_http"]
async fn roundtrip_minio_lokal_http(app: Application) -> laravel::Result<()> {
    let mentor = pengguna(Role::Mentor).await?;

    let presign = app
        .post("/api/media/presign-upload")
        .acting_as(&mentor)
        .json(json!({ "kind": "avatar", "filename": "foto.png", "content_type": "image/png", "size": 12 }))
        .await;
    presign.assert_ok();
    let body: serde_json::Value = presign.json();
    let key = body["key"].as_str().expect("presign wajib membawa key").to_owned();
    let url = body["url"].as_str().expect("presign wajib membawa url").to_owned();

    let terunggah = client::put(url)
        .body(Bytes::copy_from_slice(b"isi-uji-minio"), "image/png")
        .await?;
    assert!(terunggah.successful(), "PUT presign gagal: {}", terunggah.status());

    app.post("/api/media/complete")
        .acting_as(&mentor)
        .json(json!({ "key": key }))
        .await
        .assert_ok()
        .assert_json_path("status", "ready");

    app.get(format!("/api/media/playback?key={key}"))
        .acting_as(&mentor)
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn sukses_thumbnail_complete_klaim_antrean_dan_ukuran_nyata_tidak_sah(app: Application) -> laravel::Result<()> {
    let palsu = pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let siswa = pengguna(Role::Student).await?;

    let presign = app
        .post("/api/media/presign-upload")
        .acting_as(&mentor)
        .json(json!({ "kind": "thumbnail", "filename": "cover.png", "content_type": "image/png", "size": 1024 }))
        .await;
    presign.assert_ok();
    let key = presign.json()["key"]
        .as_str()
        .expect("presign thumbnail wajib membawa key")
        .to_owned();

    // Hanya mentor/admin dan key berpola thumbnail.
    app.post("/api/media/complete-thumbnail")
        .acting_as(&siswa)
        .json(json!({ "key": key }))
        .await
        .assert_status(403);
    app.post("/api/media/complete-thumbnail")
        .acting_as(&mentor)
        .json(json!({ "key": "thumbnail/pendek.png" }))
        .await
        .assert_status(422);

    let klaim = app
        .post("/api/media/complete-thumbnail")
        .acting_as(&mentor)
        .json(json!({ "key": key }))
        .await;
    klaim.assert_ok();
    let target = klaim.json()["key"]
        .as_str()
        .expect("klaim thumbnail wajib membawa key target")
        .to_owned();
    assert!(target.ends_with("_640.webp"), "target thumbnail tak berpola: {target}");
    app.assert_database_has(
        "media",
        json!({ "key": key, "status": "thumbnail_queued", "thumbnail_key": target }),
    )
    .await;

    // Idempoten: klaim ulang mengembalikan target yang sama.
    app.post("/api/media/complete-thumbnail")
        .acting_as(&mentor)
        .json(json!({ "key": key }))
        .await
        .assert_ok()
        .assert_json_path("key", target);

    // Complete dengan ukuran nyata melebihi kebijakan avatar (2 MB) -> 422.
    let presign_avatar = app
        .post("/api/media/presign-upload")
        .acting_as(&mentor)
        .json(json!({ "kind": "avatar", "filename": "foto.png", "content_type": "image/png", "size": 1024 }))
        .await;
    presign_avatar.assert_ok();
    let avatar_key = presign_avatar.json()["key"]
        .as_str()
        .expect("presign avatar wajib membawa key")
        .to_owned();
    palsu.atur_kepala(Some(KepalaObjek {
        ukuran_bytes: 3 * 1024 * 1024,
        mime: Some("image/png".to_owned()),
    }));
    app.post("/api/media/complete")
        .acting_as(&mentor)
        .json(json!({ "key": avatar_key }))
        .await
        .assert_status(422);
    app.assert_database_has("media", json!({ "key": avatar_key, "status": "pending" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn sukses_playback_sertifikat_dan_material_dengan_relasi_kursus(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let peserta = pengguna(Role::Student).await?;
    let orang_lain = pengguna(Role::Student).await?;
    let kursus = kursus(mentor.id, "sertifikat").await?;
    create!(Enrollment {
        user_id: peserta.id,
        course_id: kursus.id,
        ..
    })
    .await?;
    baris_media(
        "certificates/sertifikat-uji.pdf",
        JenisMedia::Certificates,
        "application/pdf",
        peserta.id,
        Some(kursus.id),
    )
    .await?;
    baris_media(
        "material/modul-uji.pdf",
        JenisMedia::Material,
        "application/pdf",
        mentor.id,
        Some(kursus.id),
    )
    .await?;

    // Sertifikat: pemilik baris dan mentor course boleh, orang lain tidak.
    app.get("/api/media/playback?key=certificates/sertifikat-uji.pdf")
        .acting_as(&peserta)
        .await
        .assert_ok();
    app.get("/api/media/playback?key=certificates/sertifikat-uji.pdf")
        .acting_as(&orang_lain)
        .await
        .assert_status(403);
    app.get("/api/media/playback?key=certificates/sertifikat-uji.pdf")
        .acting_as(&mentor)
        .await
        .assert_ok();

    // Materi: peserta dan mentor boleh, non-peserta tidak.
    app.get("/api/media/playback?key=material/modul-uji.pdf")
        .acting_as(&peserta)
        .await
        .assert_ok();
    app.get("/api/media/playback?key=material/modul-uji.pdf")
        .acting_as(&orang_lain)
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn gagal_playback_promo_kursus_draft_dan_key_legacy_tanpa_baris_media(app: Application) -> laravel::Result<()> {
    pasang_penyimpan_uji(&app);
    let mentor = pengguna(Role::Mentor).await?;
    let siswa = pengguna(Role::Student).await?;
    let admin = pengguna(Role::Admin).await?;
    let draft = create!(Course {
        title: "Kursus Promo Draft",
        slug: format!("kursus-promo-draft-{}", mentor.id),
        summary: "Ringkasan kursus promo draft",
        description: "Deskripsi kursus promo draft",
        price: 0,
        difficulty: "beginner",
        language: "id",
        learnings: Json(Vec::<String>::new()),
        requirements: Json(Vec::<String>::new()),
        status: "draft",
        promo_video_key: "video/promo-draft.mp4".to_owned(),
        mentor_id: mentor.id,
        ..
    })
    .await?;
    baris_media(
        "video/promo-draft.mp4",
        JenisMedia::Video,
        "video/mp4",
        mentor.id,
        Some(draft.id),
    )
    .await?;

    // Promo course draft: bukan peserta -> 403 (cabang course_published negatif);
    // mentor pemilik course tetap boleh.
    app.get("/api/media/playback?key=video/promo-draft.mp4")
        .acting_as(&siswa)
        .await
        .assert_status(403);
    app.get("/api/media/playback?key=video/promo-draft.mp4")
        .acting_as(&mentor)
        .await
        .assert_ok();

    // Key legacy tanpa baris media: relasi course tak bisa diturunkan.
    // Video -> ditolak kecuali admin; avatar tetap publik bagi pengguna masuk.
    app.get("/api/media/playback?key=video/legacy-tanpa-baris.mp4")
        .acting_as(&mentor)
        .await
        .assert_status(403);
    app.get("/api/media/playback?key=video/legacy-tanpa-baris.mp4")
        .acting_as(&admin)
        .await
        .assert_ok();
    app.get("/api/media/playback?key=avatar/legacy-tanpa-baris.png")
        .acting_as(&siswa)
        .await
        .assert_ok();

    Ok(())
}
