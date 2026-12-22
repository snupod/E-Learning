//! Kasus pakai modul sosial. Handler menerjemahkan HTTP menjadi panggilan ke sini;
//! aturan murni ada di `domain`, pemetaan database di `models`.
//!
//! Kontrak integrasi (lihat CATATAN/2026-12-16-sosial.md):
//! - Status peserta (`terdaftar`) dan daftar penerima pengumuman dipasok pemanggil
//!   karena pemilik data peserta adalah modul belajar yang belum dibangun.
//! - Fakta course dibaca lewat model katalog pada satu helper di bawah karena
//!   katalog belum mengekspor ambil-berdasarkan-id; penulisan counter rating
//!   lewat kontrak kernel `PencatatStatistikKursus`.

use std::collections::{HashMap, HashSet};

use laravel::db::{self, Json, col};
use laravel::model::{create, row, update};
use laravel::time::Timestamp;

use super::domain::{
    JenisNotifikasi, agregat_rating, boleh_akses_forum, boleh_balas_ulasan, boleh_hapus_konten,
    boleh_kelola_pengumuman, dedup_penerima, periksa_isi, target_balasan_diskusi, urutan_hapus_turunannya,
    validasi_rating,
};
use super::models::{Announcement, Discussion, DiscussionReply, Notification, RefNotifikasi, Review};
use crate::kernel::galat::{Galat, JenisGalat};
use crate::kernel::kontrak::pencatat_statistik_kursus::PencatatStatistikKursus;
use crate::modules::identitas::models::User;
use crate::modules::katalog::models::Course as KursusKatalog;
use crate::modules::katalog::models::Lecture as MateriKatalog;

type Hasil<T> = Result<T, Galat>;

fn sistem(galat: laravel::Error) -> Galat {
    Galat::baru(JenisGalat::Sistem, galat.to_string())
}

fn tidak_valid(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakValid, pesan)
}

fn tidak_berizin(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakBerizin, pesan)
}

fn tidak_ada(pesan: impl Into<String>) -> Galat {
    Galat::baru(JenisGalat::TidakAda, pesan)
}

/// Pelaku operasi sosial. Peran berasal dari pengguna terotentikasi
/// (sumber peran milik modul identitas; handler mengisinya).
#[derive(Clone, Copy, Debug)]
pub struct Pelaku {
    pub user_id: u64,
    pub admin: bool,
    pub mentor: bool,
}

/// Fakta course yang perlu sosial. Satu-satunya titik baca lintas modul;
/// ganti isinya bila katalog mengekspor ambil-berdasarkan-id publik.
struct FaktaKursus {
    title: String,
    status: String,
    mentor_id: u64,
}

async fn ambil_fakta_kursus(course_id: u64) -> Hasil<FaktaKursus> {
    let kursus = KursusKatalog::find(course_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Course tidak ditemukan"))?;
    Ok(FaktaKursus {
        title: kursus.title,
        status: kursus.status,
        mentor_id: kursus.mentor_id,
    })
}

fn pastikan_akses_forum(pelaku: &Pelaku, fakta: &FaktaKursus, terdaftar: bool) -> Hasil<()> {
    let pemilik = fakta.mentor_id == pelaku.user_id;
    if boleh_akses_forum(pelaku.admin, pemilik, terdaftar) {
        Ok(())
    } else {
        Err(tidak_berizin("Forum khusus peserta course ini"))
    }
}

/// Nama + peran penulis banyak pengguna dalam satu query (tanpa N+1).
async fn nama_penulis(ids: &[u64]) -> Hasil<HashMap<u64, (String, String)>> {
    let unik: Vec<u64> = {
        let mut seen = HashSet::new();
        ids.iter().copied().filter(|id| seen.insert(*id)).collect()
    };
    if unik.is_empty() {
        return Ok(HashMap::new());
    }
    let pengguna = User::find_many(unik).await.map_err(sistem)?;
    Ok(pengguna
        .into_iter()
        .map(|u| (u.id, (u.name, u.role.sebagai_str().to_owned())))
        .collect())
}

fn nama_atau(peta: &HashMap<u64, (String, String)>, id: u64, cadangan_nama: &str) -> (String, String) {
    peta.get(&id)
        .cloned()
        .unwrap_or_else(|| (cadangan_nama.to_owned(), "student".to_owned()))
}

// ---------------------------------------------------------------------------
// Notifikasi (API publik modul ini untuk modul lain)
// ---------------------------------------------------------------------------

/// Buat notifikasi untuk banyak pengguna sekaligus: penerima didedup
/// (id 0 dibuang), sisipan satu pernyataan. Mengembalikan jumlah tertulis.
/// Tidak ada push SSE in-memory; stream memolling tabel ini (lihat handler).
pub async fn buat_notifikasi(
    penerima: &[u64],
    jenis: JenisNotifikasi,
    judul: &str,
    isi: &str,
    ref_notif: Option<RefNotifikasi>,
) -> Hasil<usize> {
    let tujuan = dedup_penerima(penerima);
    if tujuan.is_empty() {
        return Ok(0);
    }
    let jenis_teks = jenis.as_str().to_owned();
    let judul = judul.to_owned();
    let isi = isi.to_owned();
    let rows = tujuan.into_iter().map(|user_id| {
        let ref_json = ref_notif.clone().map(Json);
        row!(Notification {
            user_id,
            notifikasi_type: jenis_teks.clone(),
            title: judul.clone(),
            body: isi.clone(),
            ref_: ref_json,
            read_at: None::<Timestamp>,
        })
    });
    let inserted = Notification::insert(rows).await.map_err(sistem)?;
    Ok(usize::try_from(inserted).unwrap_or(usize::MAX))
}

pub struct HalamanNotifikasi {
    pub items: Vec<Notification>,
    pub total: u64,
    pub unread_count: u64,
    pub page: u64,
    pub limit: u64,
}

pub async fn daftar_notifikasi(
    user_id: u64,
    page_raw: u64,
    limit_raw: u64,
    unread_only: bool,
) -> Hasil<HalamanNotifikasi> {
    let page = page_raw.clamp(1, 200);
    let limit = limit_raw.clamp(1, 50);
    let mut query = Notification::query().filter(Notification::user_id.eq(user_id));
    if unread_only {
        query = query.filter(Notification::read_at.is_null());
    }
    let total = query.clone().count().await.map_err(sistem)?;
    let items = query
        .order_by(Notification::created_at.desc())
        .order_by(Notification::id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .get()
        .await
        .map_err(sistem)?;
    let unread_count = jumlah_belum_dibaca(user_id).await?;
    Ok(HalamanNotifikasi {
        items,
        total,
        unread_count,
        page,
        limit,
    })
}

pub async fn jumlah_belum_dibaca(user_id: u64) -> Hasil<u64> {
    Notification::query()
        .filter(Notification::user_id.eq(user_id) & Notification::read_at.is_null())
        .count()
        .await
        .map_err(sistem)
}

/// Tandai satu notifikasi dibaca. Bukan milik pengguna, tidak ada, atau
/// sudah dibaca: sama-sama `TidakAda` (perilaku lama matchedCount = 0).
pub async fn tandai_dibaca(user_id: u64, id: u64) -> Hasil<()> {
    let affected = update!(Notification::query()
        .filter(
            Notification::id.eq(id)
                & Notification::user_id.eq(user_id)
                & Notification::read_at.is_null()
        ) {
        read_at: laravel::now()
    })
    .await
    .map_err(sistem)?;
    if affected == 0 {
        return Err(tidak_ada("Notifikasi tidak ditemukan"));
    }
    Ok(())
}

pub async fn tandai_semua_dibaca(user_id: u64) -> Hasil<()> {
    update!(Notification::query()
        .filter(
            Notification::user_id.eq(user_id) & Notification::read_at.is_null()
        ) {
        read_at: laravel::now()
    })
    .await
    .map_err(sistem)?;
    Ok(())
}

/// Id notifikasi terbaru milik pengguna (kursor awal stream SSE); 0 bila kosong.
pub async fn id_notifikasi_terbaru(user_id: u64) -> Hasil<u64> {
    let terbaru = Notification::query()
        .filter(Notification::user_id.eq(user_id))
        .order_by(Notification::id.desc())
        .first()
        .await
        .map_err(sistem)?;
    Ok(terbaru.map(|n| n.id).unwrap_or(0))
}

/// Notifikasi milik pengguna dengan id lebih besar dari kursor, terurut naik
/// (umpan polling stream SSE).
pub async fn notifikasi_sejak(user_id: u64, sejak_id: u64, batas: u64) -> Hasil<Vec<Notification>> {
    Notification::query()
        .filter(Notification::user_id.eq(user_id) & Notification::id.gt(sejak_id))
        .order_by(Notification::id)
        .limit(batas.clamp(1, 100))
        .get()
        .await
        .map_err(sistem)
}

/// Hapus notifikasi milik pengguna. Id tak ada atau bukan miliknya tetap
/// sukses (perilaku lama `deleteOne` tanpa pemeriksaan hasil).
pub async fn hapus_notifikasi(user_id: u64, id: u64) -> Hasil<()> {
    if let Some(notif) = Notification::find(id).await.map_err(sistem)?
        && notif.user_id == user_id
    {
        notif.delete().await.map_err(sistem)?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Diskusi
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct BalasanDiskusi {
    pub reply: DiscussionReply,
    pub author_name: String,
    pub author_role: String,
    pub can_delete: bool,
}

#[derive(Clone, Debug)]
pub struct ThreadDiskusi {
    pub thread: Discussion,
    pub author_name: String,
    pub author_role: String,
    pub can_delete: bool,
    pub replies: Vec<BalasanDiskusi>,
}

pub struct HalamanThread {
    pub items: Vec<ThreadDiskusi>,
    pub total: u64,
    pub page: u64,
    pub limit: u64,
}

fn bentuk_thread(
    thread: Discussion,
    replies: Vec<DiscussionReply>,
    names: &HashMap<u64, (String, String)>,
    pelaku: &Pelaku,
) -> ThreadDiskusi {
    let (author_name, author_role) = nama_atau(names, thread.user_id, "Pengguna");
    let can_delete = boleh_hapus_konten(pelaku.user_id, thread.user_id, pelaku.admin);
    let replies = replies
        .into_iter()
        .map(|reply| {
            let (author_name, author_role) = nama_atau(names, reply.user_id, "Pengguna");
            let can_delete = boleh_hapus_konten(pelaku.user_id, reply.user_id, pelaku.admin);
            BalasanDiskusi {
                reply,
                author_name,
                author_role,
                can_delete,
            }
        })
        .collect();
    ThreadDiskusi {
        thread,
        author_name,
        author_role,
        can_delete,
        replies,
    }
}

async fn balasan_untuk(thread_ids: &[u64]) -> Hasil<HashMap<u64, Vec<DiscussionReply>>> {
    let mut per_thread: HashMap<u64, Vec<DiscussionReply>> = thread_ids.iter().map(|id| (*id, Vec::new())).collect();
    if thread_ids.is_empty() {
        return Ok(per_thread);
    }
    let rows = DiscussionReply::query()
        .filter(DiscussionReply::thread_id.is_in(thread_ids.to_vec()))
        .order_by(DiscussionReply::created_at)
        .order_by(DiscussionReply::id)
        .get()
        .await
        .map_err(sistem)?;
    for row in rows {
        if let Some(vec) = per_thread.get_mut(&row.thread_id) {
            vec.push(row);
        }
    }
    Ok(per_thread)
}

async fn ambil_thread_lengkap(pelaku: &Pelaku, thread: Discussion) -> Hasil<ThreadDiskusi> {
    let per_thread = balasan_untuk(&[thread.id]).await?;
    let replies = per_thread.into_values().next().unwrap_or_default();
    let mut ids = vec![thread.user_id];
    ids.extend(replies.iter().map(|r| r.user_id));
    let names = nama_penulis(&ids).await?;
    Ok(bentuk_thread(thread, replies, &names, pelaku))
}

async fn ambil_thread(thread_id: u64) -> Hasil<Discussion> {
    Discussion::find(thread_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Diskusi tidak ditemukan"))
}

/// `course_id` pemilik satu thread (titik sambung handler thread-scoped ke
/// kontrak peserta belajar tanpa mengubah signature actions lain).
pub async fn kursus_dari_thread(thread_id: u64) -> Hasil<u64> {
    Ok(ambil_thread(thread_id).await?.course_id)
}

pub async fn daftar_thread(
    pelaku: &Pelaku,
    course_id: u64,
    terdaftar: bool,
    page_raw: u64,
    limit_raw: u64,
) -> Hasil<HalamanThread> {
    let fakta = ambil_fakta_kursus(course_id).await?;
    pastikan_akses_forum(pelaku, &fakta, terdaftar)?;
    let page = page_raw.clamp(1, 100);
    let limit = limit_raw.clamp(1, 50);
    let query = Discussion::query().filter(Discussion::course_id.eq(course_id));
    let total = query.clone().count().await.map_err(sistem)?;
    let threads = query
        .order_by(Discussion::created_at.desc())
        .order_by(Discussion::id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .get()
        .await
        .map_err(sistem)?;
    let thread_ids: Vec<u64> = threads.iter().map(|t| t.id).collect();
    let per_thread = balasan_untuk(&thread_ids).await?;
    let mut ids: Vec<u64> = threads.iter().map(|t| t.user_id).collect();
    for replies in per_thread.values() {
        ids.extend(replies.iter().map(|r| r.user_id));
    }
    let names = nama_penulis(&ids).await?;
    let items = threads
        .into_iter()
        .map(|thread| {
            let id = thread.id;
            let replies = per_thread.get(&id).cloned().unwrap_or_default();
            bentuk_thread(thread, replies, &names, pelaku)
        })
        .collect();
    Ok(HalamanThread {
        items,
        total,
        page,
        limit,
    })
}

pub async fn buat_thread(
    pelaku: &Pelaku,
    course_id: u64,
    body: &str,
    lecture_id: Option<u64>,
    terdaftar: bool,
) -> Hasil<ThreadDiskusi> {
    let fakta = ambil_fakta_kursus(course_id).await?;
    pastikan_akses_forum(pelaku, &fakta, terdaftar)?;
    let body = periksa_isi(body, 3, 2000).map_err(|g| tidak_valid(g.pesan))?;
    if let Some(lecture_id) = lecture_id {
        let materi = MateriKatalog::find(lecture_id)
            .await
            .map_err(sistem)?
            .ok_or_else(|| tidak_ada("Lecture tidak ditemukan di course ini"))?;
        if materi.course_id != course_id {
            return Err(tidak_ada("Lecture tidak ditemukan di course ini"));
        }
    }
    let thread = create!(Discussion {
        body,
        course_id,
        lecture_id,
        user_id: pelaku.user_id,
    })
    .await
    .map_err(sistem)?;
    // Kabari mentor pemilik course. Kegagalan notifikasi tidak menggagalkan thread.
    if fakta.mentor_id != 0 && fakta.mentor_id != pelaku.user_id {
        let (nama, _) = nama_penulis(&[pelaku.user_id])
            .await
            .unwrap_or_default()
            .remove(&pelaku.user_id)
            .unwrap_or_else(|| ("Siswa".to_owned(), String::new()));
        let _ = buat_notifikasi(
            &[fakta.mentor_id],
            JenisNotifikasi::DiscussionQuestion,
            "Pertanyaan baru dari siswa",
            &format!(
                "{nama} bertanya di kursus \"{}\": {}",
                fakta.title,
                potong(&thread.body, 120)
            ),
            Some(RefNotifikasi {
                kind: Some("discussion".to_owned()),
                id: Some(thread.id.to_string()),
                course_id: Some(course_id),
            }),
        )
        .await;
    }
    ambil_thread_lengkap(pelaku, thread).await
}

fn potong(teks: &str, batas: usize) -> String {
    teks.chars().take(batas).collect()
}

pub async fn tambah_balasan(
    pelaku: &Pelaku,
    thread_id: u64,
    body: &str,
    parent_reply_id: Option<u64>,
    terdaftar: bool,
) -> Hasil<ThreadDiskusi> {
    let thread = ambil_thread(thread_id).await?;
    let fakta = ambil_fakta_kursus(thread.course_id).await?;
    pastikan_akses_forum(pelaku, &fakta, terdaftar)?;
    let body = periksa_isi(body, 2, 2000).map_err(|g| tidak_valid(g.pesan))?;
    if let Some(parent_id) = parent_reply_id {
        let parent = DiscussionReply::find(parent_id)
            .await
            .map_err(sistem)?
            .ok_or_else(|| tidak_ada("Balasan induk tidak ditemukan"))?;
        if parent.thread_id != thread_id {
            return Err(tidak_ada("Balasan induk tidak ditemukan"));
        }
    }
    let _reply = create!(DiscussionReply {
        body: body.clone(),
        thread_id,
        user_id: pelaku.user_id,
        parent_reply_id,
    })
    .await
    .map_err(sistem)?;
    // Kabari penulis thread dan mentor (kecuali diri sendiri, tanpa ganda).
    let targets = target_balasan_diskusi(pelaku.user_id, thread.user_id, Some(fakta.mentor_id));
    if !targets.is_empty() {
        let (nama, _) = nama_penulis(&[pelaku.user_id])
            .await
            .unwrap_or_default()
            .remove(&pelaku.user_id)
            .unwrap_or_else(|| ("Siswa".to_owned(), String::new()));
        for target in targets {
            let untuk_mentor = target == fakta.mentor_id && fakta.mentor_id != 0;
            let (judul, isi) = if untuk_mentor {
                let judul = if target == thread.user_id {
                    "Balasan baru di diskusi Anda"
                } else {
                    "Balasan baru di forum diskusi"
                };
                (
                    judul,
                    format!(
                        "{nama} membalas di forum kursus \"{}\": {}",
                        fakta.title,
                        potong(&body, 120)
                    ),
                )
            } else {
                (
                    "Pertanyaan Anda dijawab",
                    format!("{nama} membalas: {}", potong(&body, 120)),
                )
            };
            let _ = buat_notifikasi(
                &[target],
                JenisNotifikasi::DiscussionReply,
                judul,
                &isi,
                Some(RefNotifikasi {
                    kind: Some("discussion".to_owned()),
                    id: Some(thread.id.to_string()),
                    course_id: Some(thread.course_id),
                }),
            )
            .await;
        }
    }
    ambil_thread_lengkap(pelaku, thread).await
}

pub async fn hapus_thread(pelaku: &Pelaku, thread_id: u64, terdaftar: bool) -> Hasil<()> {
    let thread = ambil_thread(thread_id).await?;
    let fakta = ambil_fakta_kursus(thread.course_id).await?;
    pastikan_akses_forum(pelaku, &fakta, terdaftar)?;
    if !boleh_hapus_konten(pelaku.user_id, thread.user_id, pelaku.admin) {
        return Err(tidak_berizin("Hanya penulis atau admin yang boleh menghapus"));
    }
    thread.delete().await.map_err(sistem)
}

pub async fn hapus_balasan(pelaku: &Pelaku, thread_id: u64, reply_id: u64, terdaftar: bool) -> Hasil<ThreadDiskusi> {
    let thread = ambil_thread(thread_id).await?;
    let fakta = ambil_fakta_kursus(thread.course_id).await?;
    pastikan_akses_forum(pelaku, &fakta, terdaftar)?;
    let reply = DiscussionReply::find(reply_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Balasan tidak ditemukan"))?;
    if reply.thread_id != thread_id {
        return Err(tidak_ada("Balasan tidak ditemukan"));
    }
    if !boleh_hapus_konten(pelaku.user_id, reply.user_id, pelaku.admin) {
        return Err(tidak_berizin("Hanya penulis atau admin yang boleh menghapus"));
    }
    let semua = DiscussionReply::query()
        .filter(DiscussionReply::thread_id.eq(thread_id))
        .order_by(DiscussionReply::id)
        .get()
        .await
        .map_err(sistem)?;
    let pasangan: Vec<(u64, Option<u64>)> = semua.iter().map(|r| (r.id, r.parent_reply_id)).collect();
    for id in urutan_hapus_turunannya(reply_id, &pasangan) {
        if let Some(row) = DiscussionReply::find(id).await.map_err(sistem)? {
            row.delete().await.map_err(sistem)?;
        }
    }
    ambil_thread_lengkap(pelaku, thread).await
}

#[derive(Clone, Debug)]
pub struct PertanyaanBelum {
    pub thread: Discussion,
    pub course_title: String,
    pub lecture_title: Option<String>,
    pub author_name: String,
    pub author_role: String,
}

pub struct HalamanPertanyaan {
    pub items: Vec<PertanyaanBelum>,
    pub total: u64,
}

#[derive(Default)]
struct HitunganThread {
    jumlah: u64,
    belum_dijawab: u64,
}

/// Hitung thread per course dan daftar thread belum dijawab (urut terbaru).
async fn hitung_thread(course_ids: &[u64]) -> Hasil<(Vec<u64>, HashMap<u64, HitunganThread>)> {
    let mut per_kursus: HashMap<u64, HitunganThread> =
        course_ids.iter().map(|id| (*id, HitunganThread::default())).collect();
    if course_ids.is_empty() {
        return Ok((Vec::new(), per_kursus));
    }
    let query = Discussion::query()
        .filter(Discussion::course_id.is_in(course_ids.to_vec()))
        .order_by(Discussion::created_at.desc())
        .order_by(Discussion::id.desc());
    // Urutan kedua pluck sama, jadi barisnya bisa dipasangkan tanpa memuat isi thread.
    let course_per_thread: Vec<u64> = query.clone().pluck(Discussion::course_id).await.map_err(sistem)?;
    let id_per_thread: Vec<u64> = query.pluck(Discussion::id).await.map_err(sistem)?;
    let terjawab: HashSet<u64> = if id_per_thread.is_empty() {
        HashSet::new()
    } else {
        DiscussionReply::query()
            .filter(DiscussionReply::thread_id.is_in(id_per_thread.clone()))
            .pluck(DiscussionReply::thread_id)
            .await
            .map_err(sistem)?
            .into_iter()
            .collect()
    };
    let mut belum = Vec::new();
    for (course_id, thread_id) in course_per_thread.into_iter().zip(id_per_thread) {
        let hitungan = per_kursus.entry(course_id).or_default();
        hitungan.jumlah += 1;
        if !terjawab.contains(&thread_id) {
            hitungan.belum_dijawab += 1;
            belum.push(thread_id);
        }
    }
    Ok((belum, per_kursus))
}

async fn id_thread_belum_dijawab(pelaku: &Pelaku) -> Hasil<Vec<u64>> {
    if !pelaku.mentor && !pelaku.admin {
        return Err(tidak_berizin("Khusus mentor atau admin"));
    }
    let mut query = KursusKatalog::query();
    if !pelaku.admin {
        query = query.filter(KursusKatalog::mentor_id.eq(pelaku.user_id));
    }
    let course_ids: Vec<u64> = query.pluck(KursusKatalog::id).await.map_err(sistem)?;
    Ok(hitung_thread(&course_ids).await?.0)
}

pub async fn daftar_belum_dijawab(pelaku: &Pelaku, limit_raw: u64) -> Hasil<HalamanPertanyaan> {
    let limit = limit_raw.clamp(1, 100);
    let ids = id_thread_belum_dijawab(pelaku).await?;
    let total = ids.len() as u64;
    let ambil: Vec<u64> = ids.into_iter().take(limit as usize).collect();
    if ambil.is_empty() {
        return Ok(HalamanPertanyaan {
            items: Vec::new(),
            total,
        });
    }
    let threads = Discussion::find_many(ambil.clone()).await.map_err(sistem)?;
    let mut judul_course: HashMap<u64, String> = HashMap::new();
    let mut judul_materi: HashMap<u64, String> = HashMap::new();
    let course_ids: Vec<u64> = threads.iter().map(|t| t.course_id).collect();
    for kursus in KursusKatalog::find_many(course_ids).await.map_err(sistem)? {
        judul_course.insert(kursus.id, kursus.title);
    }
    let lecture_ids: Vec<u64> = threads.iter().filter_map(|t| t.lecture_id).collect();
    if !lecture_ids.is_empty() {
        for materi in MateriKatalog::find_many(lecture_ids).await.map_err(sistem)? {
            judul_materi.insert(materi.id, materi.title);
        }
    }
    let names = nama_penulis(&threads.iter().map(|t| t.user_id).collect::<Vec<_>>()).await?;
    let mut per_id: HashMap<u64, Discussion> = threads.into_iter().map(|t| (t.id, t)).collect();
    let items = ambil
        .into_iter()
        .filter_map(|id| per_id.remove(&id))
        .map(|thread| {
            let (author_name, author_role) = nama_atau(&names, thread.user_id, "Siswa");
            PertanyaanBelum {
                lecture_title: thread.lecture_id.and_then(|lid| judul_materi.get(&lid).cloned()),
                course_title: judul_course
                    .get(&thread.course_id)
                    .cloned()
                    .unwrap_or_else(|| "Kursus".to_owned()),
                thread,
                author_name,
                author_role,
            }
        })
        .collect();
    Ok(HalamanPertanyaan { items, total })
}

pub async fn jumlah_belum_dijawab(pelaku: &Pelaku) -> Hasil<u64> {
    Ok(id_thread_belum_dijawab(pelaku).await?.len() as u64)
}

async fn kursus_terbit_milik(user_id: u64) -> Hasil<Vec<KursusKatalog>> {
    KursusKatalog::query()
        .filter(KursusKatalog::mentor_id.eq(user_id) & KursusKatalog::status.eq("published"))
        .order_by(KursusKatalog::title)
        .order_by(KursusKatalog::id)
        .get()
        .await
        .map_err(sistem)
}

pub struct RingkasanKursusTanyaJawab {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub jumlah_thread: u64,
    pub belum_dijawab: u64,
}

/// Kursus terbit milik mentor beserta hitungan thread dan pertanyaan belum dijawab.
pub async fn ringkasan_tanya_jawab(pelaku: &Pelaku) -> Hasil<Vec<RingkasanKursusTanyaJawab>> {
    if !pelaku.mentor && !pelaku.admin {
        return Err(tidak_berizin("Khusus mentor atau admin"));
    }
    let kursus = kursus_terbit_milik(pelaku.user_id).await?;
    let course_ids: Vec<u64> = kursus.iter().map(|k| k.id).collect();
    let (_, hitungan) = hitung_thread(&course_ids).await?;
    Ok(kursus
        .into_iter()
        .map(|k| {
            let h = hitungan.get(&k.id);
            RingkasanKursusTanyaJawab {
                id: k.id,
                title: k.title,
                slug: k.slug,
                jumlah_thread: h.map_or(0, |h| h.jumlah),
                belum_dijawab: h.map_or(0, |h| h.belum_dijawab),
            }
        })
        .collect())
}

// ---------------------------------------------------------------------------
// Ulasan
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct UlasanDto {
    pub ulasan: Review,
    pub author_name: String,
    pub course_title: Option<String>,
    pub course_slug: Option<String>,
}

pub struct HalamanUlasan {
    pub items: Vec<UlasanDto>,
    pub total: u64,
    pub page: u64,
    pub limit: u64,
}

/// Hitung ulang agregat rating course lalu tulis lewat kontrak kernel
/// `PencatatStatistikKursus`; jumlah siswa milik belajar tidak disentuh.
async fn tulis_ulang_agregat(course_id: u64) -> Hasil<()> {
    let nilai: Vec<i64> = Review::query()
        .filter(Review::course_id.eq(course_id))
        .pluck(Review::rating)
        .await
        .map_err(sistem)?;
    let (rata, jumlah) = agregat_rating(&nilai);
    let pencatat = laravel::resolve::<dyn PencatatStatistikKursus>()
        .await
        .map_err(sistem)?;
    pencatat.catat_rating(course_id, rata, jumlah).await
}

async fn bentuk_ulasan(ulasan: Review, course_title: Option<String>, course_slug: Option<String>) -> Hasil<UlasanDto> {
    let names = nama_penulis(&[ulasan.user_id]).await?;
    let (author_name, _) = nama_atau(&names, ulasan.user_id, "Pengguna");
    Ok(UlasanDto {
        ulasan,
        author_name,
        course_title,
        course_slug,
    })
}

pub async fn simpan_ulasan(
    pelaku: &Pelaku,
    course_id: u64,
    rating: i64,
    review: Option<&str>,
    terdaftar: bool,
) -> Hasil<UlasanDto> {
    let fakta = ambil_fakta_kursus(course_id).await?;
    if fakta.status != "published" && fakta.status != "archived" {
        return Err(tidak_ada("Course tidak ditemukan"));
    }
    if !terdaftar {
        return Err(tidak_berizin("Ulasan khusus peserta yang sudah mendaftar course ini"));
    }
    let rating = validasi_rating(rating)?;
    let review = periksa_isi(review.unwrap_or(""), 0, 1000).map_err(|g| tidak_valid(g.pesan))?;
    let ulasan = Review::update_or_create(
        Review::user_id.eq(pelaku.user_id) & Review::course_id.eq(course_id),
        create!(Review {
            rating,
            review,
            course_id,
            user_id: pelaku.user_id,
            ..
        }),
    )
    .await
    .map_err(sistem)?;
    tulis_ulang_agregat(course_id).await?;
    bentuk_ulasan(ulasan, None, None).await
}

pub async fn daftar_ulasan_kursus(course_id: u64, page_raw: u64, limit_raw: u64) -> Hasil<HalamanUlasan> {
    let page = page_raw.clamp(1, 100);
    let limit = limit_raw.clamp(1, 50);
    let query = Review::query().filter(Review::course_id.eq(course_id));
    let total = query.clone().count().await.map_err(sistem)?;
    let rows = query
        .order_by(Review::created_at.desc())
        .order_by(Review::id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .get()
        .await
        .map_err(sistem)?;
    let names = nama_penulis(&rows.iter().map(|r| r.user_id).collect::<Vec<_>>()).await?;
    let items = rows
        .into_iter()
        .map(|ulasan| {
            let (author_name, _) = nama_atau(&names, ulasan.user_id, "Pengguna");
            UlasanDto {
                ulasan,
                author_name,
                course_title: None,
                course_slug: None,
            }
        })
        .collect();
    Ok(HalamanUlasan {
        items,
        total,
        page,
        limit,
    })
}

pub async fn daftar_ulasan_saya(pelaku: &Pelaku) -> Hasil<Vec<UlasanDto>> {
    let rows = Review::query()
        .filter(Review::user_id.eq(pelaku.user_id))
        .order_by(Review::created_at.desc())
        .order_by(Review::id.desc())
        .get()
        .await
        .map_err(sistem)?;
    let course_ids: Vec<u64> = rows.iter().map(|r| r.course_id).collect();
    let mut info: HashMap<u64, (String, String)> = HashMap::new();
    if !course_ids.is_empty() {
        for kursus in KursusKatalog::find_many(course_ids).await.map_err(sistem)? {
            info.insert(kursus.id, (kursus.title, kursus.slug));
        }
    }
    let names = nama_penulis(&[pelaku.user_id]).await?;
    let (author_name, _) = nama_atau(&names, pelaku.user_id, "Pengguna");
    Ok(rows
        .into_iter()
        .map(|ulasan| {
            let (course_title, course_slug) = info
                .get(&ulasan.course_id)
                .cloned()
                .unwrap_or_else(|| ("Kursus".to_owned(), String::new()));
            UlasanDto {
                ulasan,
                author_name: author_name.clone(),
                course_title: Some(course_title),
                course_slug: Some(course_slug),
            }
        })
        .collect())
}

pub async fn daftar_ulasan_mentor(pelaku: &Pelaku, page_raw: u64, limit_raw: u64) -> Hasil<HalamanUlasan> {
    if !pelaku.mentor && !pelaku.admin {
        return Err(tidak_berizin("Khusus mentor atau admin"));
    }
    let page = page_raw.clamp(1, 100);
    let limit = limit_raw.clamp(1, 50);
    let course_ids: Vec<u64> = KursusKatalog::query()
        .filter(KursusKatalog::mentor_id.eq(pelaku.user_id))
        .pluck(KursusKatalog::id)
        .await
        .map_err(sistem)?;
    if course_ids.is_empty() {
        return Ok(HalamanUlasan {
            items: Vec::new(),
            total: 0,
            page,
            limit,
        });
    }
    let query = Review::query().filter(Review::course_id.is_in(course_ids.clone()));
    let total = query.clone().count().await.map_err(sistem)?;
    let rows = query
        .order_by(Review::created_at.desc())
        .order_by(Review::id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .get()
        .await
        .map_err(sistem)?;
    let mut info: HashMap<u64, (String, String)> = HashMap::new();
    for kursus in KursusKatalog::find_many(course_ids).await.map_err(sistem)? {
        info.insert(kursus.id, (kursus.title, kursus.slug));
    }
    let names = nama_penulis(&rows.iter().map(|r| r.user_id).collect::<Vec<_>>()).await?;
    let items = rows
        .into_iter()
        .map(|ulasan| {
            let (author_name, _) = nama_atau(&names, ulasan.user_id, "Pengguna");
            let (course_title, course_slug) = info
                .get(&ulasan.course_id)
                .cloned()
                .unwrap_or_else(|| ("Kursus".to_owned(), String::new()));
            UlasanDto {
                ulasan,
                author_name,
                course_title: Some(course_title),
                course_slug: Some(course_slug),
            }
        })
        .collect();
    Ok(HalamanUlasan {
        items,
        total,
        page,
        limit,
    })
}

pub struct RingkasanUlasanKursus {
    pub id: u64,
    pub title: String,
    pub slug: String,
    pub jumlah_ulasan: u64,
    pub rata_rating: f64,
}

/// Kursus terbit milik mentor dengan jumlah ulasan dan rata-rata rating.
pub async fn ringkasan_ulasan_mentor(pelaku: &Pelaku) -> Hasil<Vec<RingkasanUlasanKursus>> {
    if !pelaku.mentor && !pelaku.admin {
        return Err(tidak_berizin("Khusus mentor atau admin"));
    }
    let kursus = kursus_terbit_milik(pelaku.user_id).await?;
    let course_ids: Vec<u64> = kursus.iter().map(|k| k.id).collect();
    let mut agregat: HashMap<u64, (u64, i64)> = HashMap::new();
    if !course_ids.is_empty() {
        let baris = db::table("reviews")
            .filter(col("course_id").is_in(&course_ids))
            .select(["course_id", "rating"])
            .get::<(u64, i64)>()
            .await
            .map_err(sistem)?;
        for (course_id, rating) in baris {
            let entri = agregat.entry(course_id).or_insert((0, 0));
            entri.0 += 1;
            entri.1 += rating;
        }
    }
    Ok(kursus
        .into_iter()
        .map(|k| {
            let (jumlah_ulasan, total_rating) = agregat.get(&k.id).copied().unwrap_or((0, 0));
            RingkasanUlasanKursus {
                id: k.id,
                title: k.title,
                slug: k.slug,
                jumlah_ulasan,
                rata_rating: if jumlah_ulasan == 0 {
                    0.0
                } else {
                    total_rating as f64 / jumlah_ulasan as f64
                },
            }
        })
        .collect())
}

pub async fn hapus_ulasan(pelaku: &Pelaku, review_id: u64) -> Hasil<()> {
    let ulasan = Review::find(review_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Ulasan tidak ditemukan"))?;
    // Hanya penulis; admin tidak dikecualikan (perilaku lama).
    if !boleh_hapus_konten(pelaku.user_id, ulasan.user_id, false) {
        return Err(tidak_berizin("Hanya penulis yang boleh menghapus ulasan"));
    }
    let course_id = ulasan.course_id;
    ulasan.delete().await.map_err(sistem)?;
    tulis_ulang_agregat(course_id).await
}

pub async fn balas_ulasan(pelaku: &Pelaku, review_id: u64, reply: &str) -> Hasil<UlasanDto> {
    let mut ulasan = Review::find(review_id)
        .await
        .map_err(sistem)?
        .ok_or_else(|| tidak_ada("Ulasan tidak ditemukan"))?;
    let fakta = ambil_fakta_kursus(ulasan.course_id).await?;
    if !boleh_balas_ulasan(pelaku.admin, fakta.mentor_id == pelaku.user_id) {
        return Err(tidak_berizin(
            "Hanya pemilik course atau admin yang dapat membalas ulasan",
        ));
    }
    let reply = periksa_isi(reply, 1, 1000).map_err(|g| tidak_valid(g.pesan))?;
    let mentor_reply = reply.clone();
    let replied_at = Some(laravel::now().into());
    update!(ulasan {
        mentor_reply: mentor_reply.clone(),
        replied_at
    })
    .await
    .map_err(sistem)?;
    ulasan.mentor_reply = mentor_reply;
    ulasan.replied_at = replied_at;
    let _ = buat_notifikasi(
        &[ulasan.user_id],
        JenisNotifikasi::ReviewReply,
        "Instructor membalas ulasan Anda",
        &fakta.title,
        Some(RefNotifikasi {
            kind: Some("course".to_owned()),
            id: Some(ulasan.course_id.to_string()),
            course_id: Some(ulasan.course_id),
        }),
    )
    .await;
    bentuk_ulasan(ulasan, None, None).await
}

// ---------------------------------------------------------------------------
// Pengumuman
// ---------------------------------------------------------------------------

fn pastikan_pemilik_pengumuman(pelaku: &Pelaku, fakta: &FaktaKursus) -> Hasil<()> {
    if boleh_kelola_pengumuman(pelaku.admin, fakta.mentor_id == pelaku.user_id) {
        Ok(())
    } else {
        Err(tidak_berizin("Bukan course milik Anda"))
    }
}

/// Buat pengumuman lalu fan-out notifikasi ke penerima pemasok.
/// Daftar penerima (peserta course) dipasok pemanggil dari modul belajar.
pub async fn buat_pengumuman(
    pelaku: &Pelaku,
    course_id: u64,
    title: &str,
    body: &str,
    penerima: &[u64],
) -> Hasil<Announcement> {
    let fakta = ambil_fakta_kursus(course_id).await?;
    pastikan_pemilik_pengumuman(pelaku, &fakta)?;
    let title = periksa_isi(title, 3, 160).map_err(|g| tidak_valid(g.pesan))?;
    let body = periksa_isi(body, 5, 5000).map_err(|g| tidak_valid(g.pesan))?;
    let pengumuman = create!(Announcement {
        title: title.clone(),
        body,
        course_id,
        author_id: pelaku.user_id,
    })
    .await
    .map_err(sistem)?;
    let tujuan = dedup_penerima(penerima);
    if !tujuan.is_empty() {
        let _ = buat_notifikasi(
            &tujuan,
            JenisNotifikasi::Announcement,
            &format!("Pengumuman: {}", fakta.title),
            &title,
            Some(RefNotifikasi {
                kind: Some("course".to_owned()),
                id: Some(course_id.to_string()),
                course_id: Some(course_id),
            }),
        )
        .await;
    }
    Ok(pengumuman)
}

pub async fn daftar_pengumuman(pelaku: &Pelaku, course_id: u64, terdaftar: bool) -> Hasil<Vec<Announcement>> {
    let fakta = ambil_fakta_kursus(course_id).await?;
    let boleh = boleh_kelola_pengumuman(pelaku.admin, fakta.mentor_id == pelaku.user_id) || terdaftar;
    if !boleh {
        return Err(tidak_berizin("Khusus peserta atau pemilik course ini"));
    }
    Announcement::query()
        .filter(Announcement::course_id.eq(course_id))
        .order_by(Announcement::created_at.desc())
        .order_by(Announcement::id.desc())
        .limit(50)
        .get()
        .await
        .map_err(sistem)
}
