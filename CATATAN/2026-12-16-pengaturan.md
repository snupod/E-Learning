# Catatan — Modul pengaturan (16 Des 2026)

Status: Uji (domain hijau; integrasi rute/DAFTAR menunggu agen pengintegrasi).
Sumber perilaku: `apps/api/src/modules/pages|audit|contact|health` (+ `config/configuration.ts` untuk nama env).

## Dikerjakan

- Migrasi baru, satu tabel per berkas (MariaDB DDL commit implisit):
  - `database/migrations/2026_12_16_120001_create_pages_table.rs` — `pages`: `slug` unik, `title` varchar(160) default `''`, `content` long_text, timestamps.
  - `database/migrations/2026_12_16_120002_create_audit_logs_table.rs` — `audit_logs`: `actor_id` bigint unsigned nullable terindeks (TANPA constraint), `actor_role` default `''`, `action`, `target_type`/`target_id` nullable, `meta` JSON default `{}`, hanya `created_at`; indeks komposit lama + `(action, created_at)`.
  - `database/migrations/2026_12_16_120003_create_contact_messages_table.rs` — `contact_messages` sesuai skema lama (`organization`/`handled` default), timestamps.
  - `laravel migrate` TIDAK dijalankan (sesuai tugas). Tabel sudah diklaim `pengaturan` di `src/modul.rs` DAFTAR sejak fondasi, jadi `batas_modul` tetap utuh.
- Models di `src/modules/pengaturan/models/` (+ factory, pola `src/models/user.rs`):
  `page.rs` (`Page`, `#[default] title`), `audit_log.rs` (`AuditLog`, `meta: serde_json::Value`, hanya `created_at`), `contact_message.rs` (`ContactMessage`, `#[default] organization/handled`). Nama model menghasilkan nama tabel konvensi yang benar tanpa override.
- `domain/` Rust murni (tanpa framework):
  - `halaman.rs`: `SLUG_RESMI` + `HALAMAN_BAWAAN` ported verbatim (termasuk `&amp;`) dari `pages.service.ts`; `selesaikan()`/`gabung_admin()` menerapkan aturan lama (baris kosong→bawaan, id `default-<slug>`, daftar admin hanya slug resmi berurutan); `validasi_simpan()` padanan `upsertPageSchema`.
  - `audit.rs`: `siapkan()` mengubah sentinel `''`→NULL (`aktor_id` None bila kosong/bukan angka, tipe/id target None bila kosong), `validasi()` aksi wajib, `halaman_daftar()` klem page 1..500/limit 1..100 bawaan 1/50.
  - `kontak.rs`: `siapkan()` padanan `createContactMessageSchema` (trim semua, email lowercase, batas lama), `email_valid()`, `escape_html()` port lama.
  - `health.rs`: nama layanan (`mariadb`, `elasticsearch`, `minio`, `mailpit`), `url_probe()` memetakan basis env ke path lama (`/_cluster/health`, `/minio/health/live`, `/api/v1/info`) dan `None` bila basis kosong, `status_laporan()` = `ok` hanya bila DB utama sehat.
- `actions.rs`:
  - `ambil_halaman` (DB→fallback bawaan), `daftar_halaman_admin` (gabung resmi+DB), `simpan_halaman` (upsert per slug lalu audit `page.upsert` fire-and-forget).
  - `catat_audit` fire-and-forget persis lama: validasi gagal/gagal tulis ditelan, tidak pernah jadi galat pemanggil — pemanggil simpan halaman tetap menerima hasil simpan.
  - `daftar_audit` filter `action`/`targetType`, urut `created_at desc, id desc`, paginasi terklem.
  - `kirim_kontak`: simpan DB dulu (`handled=false` default), lalu email best-effort via `laravel::mail` (`Message` HTML dengan `escape_html`, subjek `[Kontak] <topik> — <nama>`) hanya bila `CONTACT_EMAIL_TO` terisi; semua kegagalan email ditelan. Respons handler tetap `{success:true}` seperti controller lama.
  - `cek_health`: ping MariaDB `SELECT 1` lewat `db::query!`, probe HTTP `laravel::http::client` timeout 1500ms ke `ES_NODE`/`S3_ENDPOINT`/`MAILPIT_URL`; env kosong→`tidak_dikonfigurasi` (bukan gagal). `version` dari `CARGO_PKG_VERSION`, `uptime_sec` dari `OnceLock<Instant>` proses.
- `handlers/` tipis + `routes.rs` lokal: `GET /pages/{slug}` publik, `POST /contact` dengan `Throttle::per_minute` (env `THROTTLE_CONTACT_LIMIT`, bawaan 3), `GET /health` publik, grup `/admin` ber-`Authenticate`: `GET /pages`, `PATCH /pages/{slug}`, `GET /admin/audit-logs`. Input memakai `Valid<T>`/`Query<T>` framework (aturan lama divalidasi di handler DAN domain). Routes BELUM didaftarkan ke `src/routes/*` (batas sentuh).
- `seeder.rs`: sengaja kosong (kosong doc). Bawaan hidup di domain sebagai fallback, sama seperti lama; baris DB lahir saat admin menyimpan pertama kali. Mengisi DB dari seeder hanya membekukan konten bawaan.
- Tests `tests/pengaturan/` (32 test domain murni tanpa DB/app): satu berkas per proses usulan, nama baku `alur_/sukses_/gagal_/peringatan_`.

## Verifikasi

- `cargo test --test pengaturan`: exit 0 — 32 passed, 0 failed.
- `cargo check --all-targets`: exit 0.
- `cargo clippy --all-targets -- -D warnings`: lib bersih, nol temuan pada jalur `pengaturan`; run semesta masih merah hanya oleh satu lint milik agen paralel di `tests/katalog/katalog_status_kursus.rs:89` (`clippy::obfuscated_if_else`) — di luar batas sentuh tugas ini, tidak diperbaiki dari sini. `cargo clippy --lib -- -D warnings`: exit 0.
- `cargo test --test batas_modul batas_modul_dependensi`: exit 0 (sempat menangkap self-import absolut `crate::modules::pengaturan::*` di kode sendiri — sudah diganti path relatif `super::`).
- `cargo fmt`: dijalankan. `laravel migrate`: tidak dijalankan (sesuai tugas).

## Keputusan + alasan

- `actor_id` bigint unsigned nullable TANPA foreign key: deps modul melarang constraint ke tabel identitas dari sini; docs migrations/schema tidak mengharuskan FK (`foreign_id().constrained()` opsional, sengaja tidak dipakai). Konsekuensi tercatat: id aktor lama non-angka (ObjectId Mongo) menjadi NULL saat konversi — perlu keputusan di script migrasi data.
- `pages.content` tanpa default DB: MariaDB menolak default literal untuk TEXT; default `''` lama diganti "wajib diisi" di level model/aksi (upsert selalu mengisi). `title` tetap default `''` di DB + `#[default]`.
- Health: semantik status lama dipertahankan persis — `status: ok` hanya ditentukan DB utama; cek eksternal gagal/try tidak menurunkan status, tetapi kini dibedakan `sehat|gagal|tidak_dikonfigurasi` per cek (lama hanya `ok` boolean). Probe dijalankan sekuensial (masing-masing ≤1500ms) demi kesederhanaan; paralel via `task::try_join!` adalah peningkatan bila endpoint ini mulai panas. Default localhost lama untuk `ES_NODE`/`S3_ENDPOINT`/`MAILPIT_URL` sengaja TIDAK dibawa: env kosong = tidak dikonfigurasi (keputusan tugas).
- DTO halaman: `id` string dipertahankan (`default-<slug>` saat fallback), `updated_at` snake_case (deviasi dari `updatedAt` lama — era Inertia). DTO audit selalu membawa `meta` (lama: kosong dihilangkan).
- Email kontak memakai `Message::html` satu-pesan framework (bukan view/mailable terpisah) karena isi email adalah string yang dibangun kode; struktur HTML ported dari service lama.
- `email_valid` domain adalah pemeriksaan sederhana (satu `@`, domain bertitik, tanpa spasi); validasi format ketat tetap di `Valid<KirimKontak>` (`#[validate(email)]` framework) — domain tidak menduplikasi parser Zod.
- Slug divalidasi persis enum lama (tiga slug resmi), bukan pola slug bebas.

## Blocker

- Penjaga admin belum bisa ditegakkan: model pengguna scaffold (`src/models/user.rs`) belum punya kolom peran dan modul identitas belum selesai — grup admin saat ini hanya `Authenticate` (masuk saja), dan `actor_role` audit simpan halaman dikirim `""`. Handler juga masih mengimpor `crate::models::User`; saat identitas memindahkan modelnya, sesuaikan di sini.
- Satu lint clippy semesta di `tests/katalog` milik agen paralel (tree dibagi bersama) — bukan kode modul ini; check dan test pengaturan sudah exit 0.

## Kebutuhan integrasi (agen pengintegrasi)

1. **Routes**: daftarkan `pengaturan::routes` dari grup yang benar — lama berada di bawah `/api` (frontend lama memanggil API), jadi usulan: panggil dari `src/routes/api.rs` di dalam grup API yang ada; pastikan tidak bentrok dengan fallback web dan bahwa grup `Authenticate` di modul cukup untuk sesi API (token/stateless guard identitas menyusul). Tambahkan env baru ke dokumentasi `.env` integrasi: `ES_NODE`, `S3_ENDPOINT`, `MAILPIT_URL`, `CONTACT_EMAIL_TO`, `THROTTLE_CONTACT_LIMIT` (semua opsional).
2. **DAFTAR proses** — tambahkan ke `Modul { nama: "pengaturan", proses: &[...] }` di `src/modul.rs` (jangan nama menjadi awalan nama lain) dan barisnya di `TUGAS.md` bagian "Daftar proses per modul" dengan nama sama persis, status usulan `Berjalan` (bukan `Selesai` — test performa + feature HTTP/DB belum ada):

   | ID | Nama | Test tersedia |
   |---|---|---|
   | `pengaturan_halaman_ambil` | Ambil halaman publik | alur/sukses/gagal/peringatan ✓ |
   | `pengaturan_halaman_daftar_admin` | Daftar halaman admin | alur/sukses/gagal/peringatan ✓ |
   | `pengaturan_halaman_simpan` | Simpan halaman admin | alur/sukses/gagal/peringatan ✓ |
   | `pengaturan_audit_catat` | Catat audit | alur/sukses/gagal/peringatan ✓ |
   | `pengaturan_audit_daftar` | Daftar audit admin | alur/sukses/gagal/peringatan ✓ |
   | `pengaturan_kontak_kirim` | Kirim pesan kontak | alur/sukses/gagal/peringatan ✓ |
   | `pengaturan_health_cek` | Cek health agregat | alur/sukses/gagal/peringatan ✓ |

   Kolom Performa di TUGAS diisi `-` sampai `performa_<id>` dibuat di `tests/performa/` (`#[ignore]`, release terpisah) — berkas itu di luar batas sentuh tugas modul ini. Test HTTP/DB fitur (handlers/actions terhadap MariaDB test) juga belum dibuat; 32 test sekarang murni domain.
3. **PERUBAHAN paritas** — isi `PERUBAHAN` di `tests/paritas_skema.rs` (berkas penjaga, di luar batas sentuh tugas ini) untuk perbedaan dari skema Mongo lama, minimal:
   - `site_pages` → `pages` (rename collection→tabel; isi kolom sama kecuali `content` tanpa default DB).
   - `audit_logs`: `actorId` string bebas default `''` → `actor_id` bigint unsigned NULL tanpa FK; `targetType`/`targetId` `''` → NULL; `meta` Object → JSON default `'{}'`; hanya `created_at` (sama).
   - `contact_messages`: identik substansi (default sama, `handled` boolean sama).
   - health: tanpa tabel (sama); cek `mongo` → `mariadb`; default basis env localhost lama → kosong berarti tidak dikonfigurasi.
4. **Migrasi**: jalankan `laravel migrate` oleh pengintegrasi (tiga berkas `2026_12_16_12000x` siap; tabel sudah terdaftar pemiliknya di DAFTAR).
5. **Admin guard**: tegakkan peran admin lewat kebijakan/middleware identitas pada grup `/admin` modul ini, lalu isi `actor_role` dari peran pengguna asli di `handlers::halaman::admin_update`.
