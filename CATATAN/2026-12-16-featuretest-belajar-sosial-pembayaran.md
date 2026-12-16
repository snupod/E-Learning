# Catatan — HTTP feature test belajar + sosial + pembayaran (16 Des 2026)

Status: tiga suite baru hijau (2 test per modul, 6 total). Tidak ada
perubahan kode modul — tidak ditemukan bug perilaku pada jalur yang
diuji. Satu skenario pembayaran (webhook bertanda tangan valid via HTTP)
tidak ter-cover; alasannya di bawah, bukan ditutupi dengan test palsu.

Berkas baru (hanya ini yang disentuh tugas ini):

- `tests/belajar_http.rs` — 2 test
- `tests/sosial_http.rs` — 2 test
- `tests/pembayaran_http.rs` — 2 test

## Skenario per modul

Semua test memakai sesi sungguhan: user factory (peran eksplisit via
`role: Role::Mentor/Admin`) -> login `POST /auth/login` -> cookie dibawa
ke grup api (pola `tests/smoke_grup.rs`). Fixture course/section/lecture/
quiz/kupon memakai `create!` model; tidak ada id dihardcode. Fakes
`mail::fake()` + `queue::fake()` diikat seumur test.

### Belajar (`belajar_http.rs`)

Alur utuh satu kursus gratis published (3 materi + 1 tugas terpasang):

1. `POST /api/enrollments` siswa -> 200; duplikat -> **409**.
2. Tandai video selesai sebelum tuntas -> **422**; simpan posisi video
   sampai `finished` (durasi fixture 2 dtk) lalu
   `POST /api/enrollments/{course}/progress` -> done 1/3, 33%.
3. Kuis MCQ `POST /api/learning/{course}/lectures/{lecture}/quiz-attempt`
   jawaban benar -> score 100, `passed: true`, progres 66%.
4. Mentor membuat tugas MCQ terpasang bab
   (`POST /api/mentor/courses/{course}/assignments`); siswa kumpul
   (`POST /api/assignments/{id}/submit`) -> `graded`, score 100,
   `passed: true`, correct 2 (auto-nilai).
5. Catatan: `PUT /api/notes` lalu `GET /api/notes?course_id&lecture_id`
   mengembalikan isi yang sama.
6. `POST /api/certificates/issue` sebelum 100% -> **422**.
7. Kuis campuran esai: attempt -> `pending_review: true`, belum lulus;
   mentor daftar (`quiz-grading`) lalu nilai 90 -> `graded`,
   `passed: true`; progres 100% dan `enrollments.progress_percent`
   terkonfirmasi baca ulang DB (= 100).
8. Sertifikat terbit (`status: processing`, kode `LMS-...`) dan
   verifikasi publik tanpa login `GET /api/certificates/verify?code=`
   -> `valid: true` + nama holder + judul kursus.

Test galat: enroll tanpa login -> **401**; enroll langsung kursus
berbayar -> 422; `course_id` tak ada -> 422 (validasi `exists`).

### Sosial (`sosial_http.rs`)

Peserta dibuktikan lewat enroll HTTP belajar sungguhan; orang luar
tidak enroll.

1. Orang luar buat thread diskusi -> **403**; buat ulasan -> **403**.
2. Peserta buat thread -> mentor `unanswered-count` = 1; mentor balas
   -> 0; peserta balas lagi; daftar thread memuat 2 balasan.
3. Ulasan upsert: rating 5 -> course (baca ulang `Course::find`)
   `rating_count` 1, `rating_avg` 5.0; upsert peserta sama rating 4 ->
   id ulasan sama, agregat course 4.0/1 (terbaca ulang dari DB).
   Rating 9 -> **422**.
4. Siswa buat pengumuman mentor -> 403. Mentor buat pengumuman ->
   notifikasi peserta muncul: `unread-count` 2 (balasan mentor +
   pengumuman).
5. Notifikasi: `PATCH /{id}/read` -> unread 1; tandai ulang -> **404**
   (paritas lama); `POST /read-all` -> unread 0; baris pengumuman
   terkonfirmasi `read_at` terisi lewat query model langsung.

Test galat: tanpa login `GET /api/notifications` -> 401; siswa biasa
memanggil antrean belum-dijawab mentor -> 403.

### Pembayaran (`pembayaran_http.rs`, mode mock)

Kursus Rp100.000 + kupon fixed `HEMAT25` Rp25.000 (cakupan kosong,
mentor kupon = mentor kursus).

1. `POST /api/payments/create` -> `mock: true`, gross 75.000,
   discount 25.000, settled false. Tidak ada panggilan jaringan
   (server key kosong di `.env` test = mode mock).
2. Webhook signature salah (publik, tanpa sesi) -> **403**
   "Signature webhook tidak valid"; order tetap `pending` (baca ulang
   DB).
3. `POST /api/payments/dev-settle` -> settlement; enrollment
   `source = "purchased"` tercatat; fulfillment tuntas.
4. `earnings_ledger`: gross 75.000, `platform_fee_percent` 10.0,
   net **67.500** (fee 7.500). Kupon `used_count` 1 (baca ulang).
5. Invoice terbit: `number == nomor_invoice(order_id)` dari domain
   pembayaran (deterministik, awalan `INV-`), amount 75.000,
   discount 25.000. `GET /api/invoices/{order_id}/pdf` -> 200,
   `content-type: application/pdf`, badan berawalan `%PDF`.
6. Payout: siswa buat payout admin -> **403**; admin buat ->
   `status: paid`; reject dari paid -> **422** dan status tetap
   `paid` (baca ulang DB).

Test galat: checkout tanpa login -> 401; checkout kursus gratis
lewat pembayaran -> 422.

## Bug ditemukan dan diperbaiki

**Tidak ada perbaikan kode modul.** Seluruh jalur di atas lulus
terhadap kode yang ada, termasuk titik-titik rawan pola
mutate-then-`update!` (catatan upsert, nilai esai + hitung ulang
progres, agregat ulasan, fulfillment pembayaran) — semuanya
terkonfirmasi tersimpan lewat baca ulang DB, bukan hanya respons 200.

Dua temuan di luar kode modul ini (dilaporkan, tidak diperbaiki di
batas sentuh tugas ini):

1. **Webhook pembayaran bertanda tangan valid tidak bisa diuji HTTP
   dengan `with_env` test.** Percobaan nyata dilakukan: app khusus
   `MIDTRANS_SERVER_KEY=kunci-uji + PAYMENTS_MOCK=true` via
   `app::testing::configure().with_envs(...)`, signature dihitung
   dengan `tanda_tangan_untuk` dari domain pembayaran — tetap **403**
   "Signature webhook tidak valid". Akar (terverifikasi di sumber
   framework `laravel-rust-core-0.3.0/src/config/env.rs`):
   `konfigurasi()` pembayaran membaca `Env::from_process()` = env
   proses OS + `.env`, yang memang tidak melihat override `with_env`
   milik Application test; dan `verifikasi_tanda_tangan` menolak key
   kosong dengan benar. Pola `Env::from_process()` yang sama dipakai
   modul `ai`, `pencarian`, dan adaptor penyimpan — perbaikan benar
   (mis. config section pembayaran yang dibaca dari `Config` aplikasi,
   pola `src/config/services.rs`) adalah keputusan lintas modul, di
   luar "perbaikan minimal modul" tugas ini. Test percobaan itu
   dihapus dari suite (bukan dibiarkan merah); settlement jalur
   webhook tetap ter-cover di level domain oleh suite pembayaran
   existing (vektor SHA-512 FIPS + verifikasi tanda tangan), dan
   jalur HTTP settlement ter-cover lewat dev-settle (per "atau" di
   tugas).
2. **Build sempat merah oleh agen paralel guard peran**:
   `src/http/middleware/mod.rs` E0255 (`require_role` terdefinisi
   ganda) sesaat setelah mereka mulai memasang guard. Mereka
   memperbaikinya sendiri; suite ini lulus terhadap hasil akhir
   guard mereka (endpoint mentor/admin diuji dengan user berperan
   sungguhan, bukan asumsi admin).

## Belum ter-cover

- Webhook valid via HTTP (di atas) dan Snap/sync gateway sungguhan
  (jaringan; di luar mode mock).
- Endpoint lain ketiga modul di luar alur tugas: grant admin
  enrollments, daftar peserta mentor, statistik kuis, CRUD tugas
  mentor selain create, pengumpulan tugas esai + nilai manual tugas,
  hapus diskusi/ulasan/notifikasi, stream SSE notifikasi, CSV
  pendapatan/payout, halaman Inertia (sudah ada suite `*_web.rs`
  terpisah).
- Halaman web ketiga modul (suite `belajar_web.rs`,
  `pembayaran_web.rs` existing tidak disentuh).

## Verifikasi (`apps/lms`)

- `cargo test --test belajar_http --test sosial_http
  --test pembayaran_http`: **6 passed, 0 failed** (2 + 2 + 2).
- `cargo clippy --test belajar_http --test sosial_http
  --test pembayaran_http -- -D warnings`: **bersih** untuk ketiga
  berkas ini. `cargo clippy --all-targets -- -D warnings` global
  saat ini gagal hanya di `tests/pencarian_http.rs:165`
  (`clippy::cmp_owned`, milik agen paralel pencarian, bukan tugas
  ini).
- `cargo fmt --check`: ketiga berkas bersih (diff fmt yang tersisa
  di workspace juga hanya `tests/pencarian_http.rs` milik agen
  paralel).
