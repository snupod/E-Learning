# Catatan — Integrasi batch 2 (belajar + sosial + media)

Status: terintegrasi dan terverifikasi (migrasi 14 berkas jalan, seeder aman,
seluruh test hijau). Proses-proses batch 2 berstatus `Berjalan` di `TUGAS.md`
(bukan `Selesai`: belum ada HTTP feature test per modul selain smoke integrasi
di bawah, suite performa batch 2 belum ada, guard peran halus belum ditegakkan).

## Yang dikerjakan

- **`src/modul.rs` DAFTAR**: belajar tabel `+= "assignment_questions"` + 6
  proses (`belajar_enrollment`, `belajar_progres`, `belajar_kuis`,
  `belajar_tugas`, `belajar_catatan`, `belajar_sertifikat`); sosial + 4 proses
  (`sosial_diskusi`, `sosial_ulasan`, `sosial_pengumuman`, `sosial_notifikasi`);
  media tabel `= ["media"]` + 4 proses (`media_presign`, `media_playback`,
  `media_raw`, `media_thumbnail`). `TUGAS.md`: 14 baris proses baru +
  baris utama belajar/sosial/media naik ke `Berjalan`.
- **Perbaikan self-import media** (`src/modules/media/models/media.rs`):
  jalur absolut `crate::modules::media::...` (termasuk tautan doc) diganti
  relatif `super::super::domain::media::...`. Tanpa ini `batas_modul`
  menggagalkan build ("media mengimpor media"); tidak ada perubahan logika.
- **Routes**: belajar, sosial, media didaftarkan ke grup **api**
  (`src/routes/api.rs`), mengikuti katalog/pengaturan batch 1 (prefix `/api`,
  kontrak JSON lama). Keputusan sesi di bawah berlaku untuk batch 1 juga.
- **Kontrak belajar→sosial** (`src/kernel/kontrak/pengirim_notifikasi.rs`,
  baru): trait murni `PengirimNotifikasi` — `kirim_ke_satu`/`kirim_ke_banyak`
  (user_id, jenis teks, judul, isi, `RefTujuan` opsional {jenis_ref, id,
  course_id}). Adaptor `src/adaptor/pengirim_notifikasi.rs` menerjemahkan ke
  `sosial::actions::buat_notifikasi` (jenis teks → `JenisNotifikasi::
  dari_str_atau_system`). Didaftarkan sebagai singleton
  `#[singleton(as = dyn PengirimNotifikasi)]` di `src/app.rs`. Stub
  `kirim_notifikasi_pesan` di actions belajar diganti: resolusi
  `laravel::resolve::<dyn PengirimNotifikasi>()` (mengembalikan `Inject`),
  lalu kirim best-effort. Kedua titik panggil lama kini benar-benar mengirim:
  enroll dengan `welcome_message` → `course_welcome` /
  `Selamat datang di "{title}"`; progres baru 100% dengan `congrats_message`
  → `course_congrats` / `Selamat! Anda menyelesaikan "{title}"`; ref =
  course (id teks + course_id numerik) seperti pola sosial.
- **Kontrak sosial→belajar**: actions publik baru di belajar
  `apakah_terdaftar(user_id, course_id) -> Hasil<bool>` dan
  `daftar_penerima_pengumuman(course_id) -> Hasil<Vec<u64>>` (peserta
  enrolled terurut id enrollment). Handler sosial yang sebelumnya memasok
  `false`/kosong kini memakai actions itu lewat helper async di
  `handlers/mod.rs` sosial: diskusi index/store (course dari path),
  store_reply/destroy/destroy_reply (course dari thread lewat helper tipis
  baru `sosial::actions::kursus_dari_thread`), ulasan upsert (course dari
  input), pengumuman index mentor/siswa (course dari path), dan fan-out
  pengumuman (penerima dari actions belajar). Logika actions tidak berubah.
- **Katalog baca-by-id: tidak disentuh.** `cargo test --test batas_modul`
  hijau 12/12 setelah DAFTAR diperbarui: impor katalog dari belajar/sosial
  berarah ke modul lebih dasar dan tak ada kode modul menyebut tabel modul
  lain (baca course lewat model publik katalog tetap pada helper terpusat
  `ambil_course` belajar / `ambil_fakta_kursus` sosial, sesuai butir/task 5
  "bila sudah bersih, jangan sentuh").
- **Adaptor MinIO nyata** (`src/adaptor/penyimpan.rs` ditulis ulang):
  feature `s3` diaktifkan di `Cargo.toml`; dua disk S3 on-demand dibangun
  `storage::build(S3Disk)` dari env `S3_*` — internal (`S3_ENDPOINT`) untuk
  head/exists/ambil, publik (`S3_PUBLIC_ENDPOINT`, jatuh ke internal bila
  kosong) khusus presign. Path-style bila `S3_FORCE_PATH_STYLE=true`.
  Env dibaca lewat `Env::from_process()` framework (bukan `std::env`:
  jalur create/test tidak memuat `.env` ke process env, terbukti empiris
  oleh kegagalan pertama adaptor). `.env` ditambah tujuh variabel `S3_*`
  persis tugas. Deviasi (di bawah): Content-Type/Content-Length tidak
  ditandatangani.
- **Test baru**: `tests/media/presign_minio.rs` (offline bentuk URL presign
  + roundtrip MinIO `#[ignore]`), 4 test domain `media_raw` di
  `tests/media/thumbnail_raw.rs` (proses `media_raw` sebelumnya hanya
  ter-cover lewat test thumbnail), dan `tests/smoke_grup.rs` (bukti sesi +
  kontrak, di bawah).
- **PERUBAHAN paritas** (`tests/paritas_skema.rs`): entri kolom belajar
  sesuai usulan CATATAN belajar, entri sosial (rename tabel + id numerik +
  `notifications.type` ENUM + `author_id`), media sebagai tabel baru;
  perbedaan non-kolom ketiga modul dicatat sebagai komentar di atas
  `PERUBAHAN` mengikuti preseden batch 1.

## Keputusan grup rute + bukti smoke

**Keputusan: tetap di grup api, tambahkan middleware sesi ke grup api.**
Di `src/app.rs` grup api kini berisi `EncryptCookies` lalu `StartSession`
(urutan sama seperti grup web, tanpa CSRF), satu titik untuk semua rute
`/api` batch 1+2 termasuk stream SSE sosial.

Alasan (docs `routing.md`/`authentication.md`/`session.md`): grup api
stateless tidak memulai sesi, sedangkan seluruh modul memakai guard sesi
identitas + extractor `Authenticated<User>`; request guard token tidak ada
sistemnya. Memindah rute terautentikasi ke grup web mengubah prefix dari
kontrak `/api` lama dan menarik CSRF grup web ke API JSON (termasuk POST
publik seperti kontak) — lebih invasif. Middleware sesi pada grup api
mempertahankan prefix, tanpa CSRF, dan berjalan sebelum grup `Authenticate`
modul (urutan: grup → grup rute → rute).

**Bukti empiris** (`tests/smoke_grup.rs`, feature test HTTP dengan cookie
login sungguhan, bukan `acting_as`):
- Sebelum fix: login web OK dan `GET /auth/me` (grup web) 200, tetapi
  `GET /api/enrollments/me` **500** — *"can't authenticate the user: this
  route has no request guard and no session; add `Authenticate::via::<G>()`
  to the route, or move it to the `web` group"*.
- Sesudah fix: login → cookie dibawa ke `GET /auth/me` (web, 200),
  `GET /api/enrollments/me` (belajar), `GET /api/notifications` (sosial),
  `GET /api/mentor/courses` (katalog batch 1) — semua **200**. Test yang
  sama membuktikan enroll HTTP pada kursus published gratis ber-
  `welcome_message` mengirim notifikasi `course_welcome` yang muncul di
  `GET /api/notifications`, dan singleton `dyn PengirimNotifikasi`
  ter-resolve + terkirim (bait `Halo integrasi` terdaftar di tabel).

Catatan: grup api bersesi berarti API ini stateful seperti SPA lama
(cookie SameSite bawaan); tidak ada perlindungan CSRF di grup api
(paritas perilaku API lama). Token CSRF/stateful-CSRF untuk api adalah
keputusan keamanan lanjutan, bukan bagian integrasi ini.

## Adaptor MinIO (deviasi)

- **Content-Type/Content-Length TIDAK ikut ditandatangani.** API disk
  framework (`Disk::temporary_upload_url`) tidak menerima header untuk
  ditandatangani; `S3::presign` framework hanya menandatangani host.
  Mitigasi yang sudah ada di modul media: `complete` memvalidasi ukuran
  nyata dari `head` internal, bukan klaim klien. Menandatangani header
  butuh klien S3 langsung (crate `aws-sdk-s3` sebagai dependensi langsung
  aplikasi) — di luar batas tugas integrasi ini (hanya mengaktifkan fitur
  `s3` framework), dicatat sebagai deviasi.
- Path-style dan endpoint publik terpisah **didukung** framework via dua
  disk on-demand (`S3Disk::path_style()` + endpoint berbeda per disk),
  jadi tidak ada deviasi di dua hal itu.
- Presign download tidak membawa `ResponseContentDisposition=inline`
  lama (API framework tidak mendukung parameter itu; perilaku lama dicatat
  media sejak awal).
- Uji: `bentuk_url_presign_download_publik` (offline, tanpa network)
  mengasertikan pola `http://127.0.0.1:9000/lms-media/<key>?` +
  `X-Amz-Signature` + `X-Amz-Expires` dalam rentang TTL. Roundtrip nyata
  `presign_download_minio_lokal` bertanda `#[ignore]` (butuh MinIO lokal):
  **dijalankan manual dan lulus** di mesin ini (PUT presign → head ukuran
  cocok → GET presign mengembalikan isi sama), bucket `lms-media` sudah
  ada di MinIO lokal. Jalankan ulang:
  `cargo test --test media -- --ignored presign_download_minio_lokal`.

## Migrasi

`laravel migrate` menjalankan **14 berkas batch 2 tanpa gagal pada
percobaan pertama** (belajar 140001–140008, sosial 150001–150005, media
160001) — **tidak ada satu pun file migrasi yang perlu diperbaiki**.
`laravel db:seed` dijalankan sukses (idempoten; seeder identitas melewatkan
diri karena `ADMIN_EMAIL`/`ADMIN_PASSWORD` belum diatur, seperti batch 1).

## Verifikasi (semua di `apps/lms`)

- `laravel migrate`: 14 migrasi batch 2 jalan; ulangan berikutnya
  "No pending migrations found". `laravel db:seed`: sukses.
- `cargo test`: **243 passed, 0 failed, 6 ignored** (5 performa katalog lama
  + 1 roundtrip MinIO). Rincian: lib 5, api 1, batas_framework 3,
  batas_modul 12, belajar 40, identitas 50, katalog 36, matriks_uji 16,
  media 20, paritas_skema 8, pengaturan 32, smoke_grup 1, sosial 18,
  welcome 1. Test MinIO ignored di atas juga dijalankan manual: 1 passed.
- `cargo clippy --all-targets -- -D warnings`: hijau.
- `cargo fmt --check`: hijau.
- `laravel route:list`: rute belajar (`/api/enrollments*`, `/api/learning*`,
  `/api/assignments*`, `/api/notes*`, `/api/certificates*`,
  `/api/mentor/*`, `/api/admin/enrollments/grant`), sosial
  (`/api/discussions*`, `/api/reviews*`, `/api/mentor/courses/{course}/announcements`,
  `/api/courses/{course}/announcements`, `/api/notifications*` +
  `/stream`), media (`/api/media/raw|presign-upload|complete|playback|complete-thumbnail`)
  muncul tanpa konflik dengan rute katalog batch 1.
- Smoke sesi grup rute: bukti di seksi keputusan di atas.

## Keputusan + sisa pekerjaan

- **Guard peran halus belum ditegakkan**: rute mentor/admin belajar,
  sosial, media, katalog, pengaturan hanya `Authenticate`; peran ditegakkan
  actions/handler sebatas yang sudah ada (mis. `pelaku` membaca `Role` asli,
  grant/daftar admin menolak non-admin di actions). Perlu middleware/policy
  peran (`mentor`/`admin`) dari model identitas sebelum produksi.
- **HTTP feature test batch 1–2 belum ada** selain smoke integrasi
  (`tests/smoke_grup.rs`): handler→actions→MariaDB per modul belum
  diuji HTTP secara menyeluruh. Test modul batch 2 saat ini domain murni.
- **Job thumbnail & render PDF belum dipasang**: media `complete-thumbnail`
  hanya klaim baris `thumbnail_queued` (eksekusi varian webp butuh crate
  gambar — keputusan integrasi lanjutan); belajar sertifikat berhenti di
  antrean persisten (`processing` + lease + maks 5 percobaan) tanpa worker
  render/email. Pendaftaran baris media `kind=certificates` saat terbit
  (CATATAN media butir 8) juga belum dilakukan.
- **Konteks relasi playback media masih kosong**: handler playback
  meneruskan `KonteksRelasi::default()`; matriks lengkap (pemilik course,
  enrolled, pemilik sertifikat dari belajar) butuh pengisian handler dari
  API publik katalog/belajar — actions sudah menurunkan kepemilikan
  sertifikat/lampiran dari baris media bila terisi.
- **Audit grant admin**: handler grant belajar belum menulis audit
  `enrollment.grant` ke pengaturan (kontrak audit lintas modul belum ada).
- **Counter**: belajar/sosial sama-sama menulis counter katalog lewat
  `hitung_ulang_counter` publik dengan nilai pihak lain dipertahankan
  (students_count dari course saat ini untuk rating sosial; rating
  dipertahankan untuk students_count belajar) — rawan tertimpa dua arah
  bila bersamaan; kontrak statistik terpadu tetap usulan lanjutan.
- **Email sertifikat & event `course.enrolled`** belum dipasang (kontrak
  mailer/event belum ada).
- **Halaman Inertia** batch 1–2 belum dibuat; grup api bersesi di atas
  adalah jembatan sampai halaman itu ada.
- **Env production**: `S3_*` di `.env` lokal menunjuk MinIO
  `127.0.0.1:9000` dengan kredensial dev — wajib diganti kredensial nyata
  di luar pengembangan. `S3_UPLOAD_TTL_SEC`/`S3_PLAYBACK_TTL_SEC` belum
  diatur (actions memakai bawaan domain 900/3600).
- **CSRF grup api**: sengaja tidak ditambahkan (paritas API lama);
  pertimbangkan token CSRF untuk mutasi API bersesi pada hardening
  keamanan berikutnya.
- Scaffold `src/models/user.rs` masih ada dan tidak dipakai guard
  (sisa batch 1, belum dibersihkan).

## Terblokir

- Tidak ada blocker integrasi. Sisa di atas adalah pekerjaan lanjutan/
  keputusan koordinator (guard peran, job, feature test HTTP penuh,
  halaman Inertia), bukan kegagalan verifikasi.
