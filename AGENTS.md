# Laravel for Rust Application — LMS

Aplikasi ini adalah penulisan ulang LMS (sebelumnya NestJS API + React SPA) menjadi
Laravel for Rust monolith dengan Inertia + React + TypeScript + Tailwind.
Kode lama sudah dihapus dari repo setelah migrasi — perilaku pembanding masih bisa
dilihat di riwayat git (commit sebelum `d23c967`) dan ringkasannya di `CATATAN/`.

## Project Layout

- `src/app.rs` — Application configuration (`Application::configure()`), migrations, auth, routing, middleware.
- `src/routes/` — Route definitions (`web.rs`, `api.rs`, `channels.rs`).
- `src/http/handlers/` — Request handlers organized by resource.
- `src/http/middleware/` — Application middleware (including `HandleInertiaRequests`).
- `src/models/` — Database models and factories.
- `src/config/` — Application configuration structs.
- `src/console/` — Console commands.
- `src/events/` & `src/listeners/` — Application events and listeners.
- `database/migrations/` — SQL migrations (MariaDB).
- `resources/js/pages/` — Inertia React page components.
- `tests/` — Feature and direct component tests (`#[laravel::test]`).

## Perintah

- Run tests: `cargo test` (filter by name, e.g. `cargo test auth`)
- Run app commands: `laravel <command>` (e.g. `laravel route:list`, `laravel migrate`), atau `cargo run -- <command>`
- Lint Rust: `cargo clippy --all-targets` — wajib hijau, `-D warnings`
- Format Rust: `cargo fmt`
- Typecheck frontend: `npm run types:check`
- Lint/format frontend: `npm run check` / `npm run check:fix`
- Build frontend: `npm run build`

## Skills

Load the relevant skill under `.agents/skills/` when working on these areas:

- `writing-laravel-rust-apps` — Dokumentasi framework versi terpasang, struktur aplikasi, resource handlers, action functions, gaya Rust.
- `database-and-models` — Model, typed queries, relasi, forward-only migrations, schema builder, factories.
- `validation-and-input` — Typed request bodies (`Valid<T>`), query structs (`Query<T>`), authorization hooks, custom rules.
- `auth-and-authorization` — Session/request auth, halaman auth, `#[policy]`, permission checks.
- `queues-and-workflows` — Queued jobs, durable workflows, events, listeners, scheduled tasks.
- `testing-laravel-rust-apps` — Feature tests, database/factory/seeder setup, faking subsystems, test job/scheduled.
- `inertia-frontend` — Inertia v3 + React + TypeScript pages, forms, shared props, Vite Plus assets.
- `upgrading-laravel-rust` — Upgrade `laravel-rust` dan penerapan `docs/upgrade.md`.

## Kemajuan wajib dicatat

- `TUGAS.md` adalah daftar tugas resmi: status tiap proses migrasi dan keputusan. `CATATAN/` berisi satu catatan per pengerjaan.
- Awal sesi: baca `TUGAS.md` dan catatan terakhir, buka catatan baru, tandai proses yang dikerjakan sebagai `Berjalan`.
- Sebelum berhenti: tutup catatan (hasil verifikasi, keputusan + alasan, yang terblokir, lanjutan) dan perbarui `TUGAS.md`.
- Status `Selesai` hanya bila test lulus, `cargo clippy --all-targets -- -D warnings` hijau, dan verifikasi manual yang relevan dilakukan.

## Modular monolith

- Peta modul ada di `src/modul.rs` (`DAFTAR`): urutan = arah dependensi, `tabel` = tabel milik modul, `proses` = proses terdaftar.
- Kode bisnis hidup di `src/modules/<modul>/`; API publik hanya lewat `mod.rs`. Kode lintas modul yang tipis hidup di `src/kernel/`.
- Tiap modul hanya membaca/mengubah tabel miliknya. Modul lain diakses lewat API publik modul atau event/listener — bukan import jalur internal atau SQL langsung.
- Modul hanya boleh mengimpor modul yang lebih dasar (lebih awal di `DAFTAR`). Aliran sebaliknya lewat event/listener atau kontrak kernel.
- Arah dependensi satu jalur: modul → kernel → framework. Kernel tidak mengimpor modul.
- Kontrak lintas modul = trait di `src/kernel/kontrak/`. Penyedia mendaftar dengan `#[singleton(as = dyn Kontrak)]`; pemakai lewat `Inject<dyn Kontrak>`. Di test diganti tiruan via `app.swap_as`.
- `cargo test --test batas_modul` menggagalkan build bila tabel tak punya pemilik, tabel diklaim dua modul, modul mengimpor modul lebih lanjut, atau kode modul menyebut tabel modul lain.

Peta modul LMS (urutan arah dependensi, dari paling dasar):

1. `identitas` — users, auth, role/izin (tabel: `users`, `email_verifications`, `password_resets`)
2. `pengaturan` — pages, audit_logs, contact_messages, health (tabelnya)
3. `katalog` — categories, courses, sections, sub_sections, lectures, quizzes, articles, coupons
4. `belajar` — enrollments, lecture_progress, assignments, assignment_submissions, notes, certificates
5. `sosial` — discussions, discussion_replies, reviews, announcements, notifications
6. `media` — S3/MinIO presign, playback, thumbnail (tabel metadata media)
7. `pembayaran` — payments, invoices, payouts, ai_orders
8. `ai` — ai_sessions, ai_messages, relay ke layanan AI eksternal
9. `pencarian` — Elasticsearch + fallback SQL

## Skema dan pemuatan data

- Skema tidak harus identik dengan Mongo lama. Boleh dibedah supaya lebih rapi (relasional): id = kunci asing, tanggal = tanggal, urutan kolom `id`, kolom data, kunci asing, `created_at`, `updated_at`.
- Setiap perbedaan dari struktur Mongo lama wajib tercatat di `PERUBAHAN` pada `tests/paritas_skema.rs` beserta alasannya.
- Letak data: satu data satu tempat, pada modul pemiliknya. Tabel/kolom tanpa keperluan tidak dibuat.
- Pemuatan data: relasi selalu eager load; daftar selalu dipaginasi/`limit` + urutan deterministik; kolom filter/sort punya indeks; seeder memakai sisipan massal.
- Seeder hidup di modul pemilik datanya (`src/modules/<modul>/seeder.rs`), aman dijalankan ulang.

## Logika inti Rust murni

- Logika bisnis = struct/module Rust murni, terpisah dari handler HTTP dan tipe framework.
- Tiap modul berlapis: `domain/` (Rust murni: entitas, aturan, perhitungan; hanya std + `jiff` + kernel), `models/` (pemetaan ORM), `actions.rs` (kasus pakai), `handlers/` + `routes.rs` (HTTP).
- Handler tidak berisi aturan bisnis — hanya menerjemahkan HTTP menjadi panggilan aksi.
- `src/kernel/` seluruhnya Rust murni, tidak menyebut framework; waktu pakai `jiff`.
- `src/adaptor/` satu-satunya jembatan kernel ↔ framework, tetap tipis.
- `cargo test --test batas_framework` menggagalkan build bila kernel/`domain/` menyebut `laravel`.
- Logika kernel & `domain/` diuji dengan test murni tanpa aplikasi dan tanpa database.

## Tiap proses diuji

- Proses didaftarkan pada `proses` modulnya (`src/modul.rs`) dan dicatat di `TUGAS.md`.
- Nama fungsi test baku: `alur_<id>`, `sukses_<id>`, `gagal_<id>_<sebab>`, `peringatan_<id>_<kasus>`, `performa_<id>`.
- Test proses modul di `tests/<modul>/<proses>.rs`, dimuat dari `tests/<modul>/main.rs`; satu berkas per proses.
- Proses tanpa jalur peringatan tetap diuji `peringatan_<id>_tanpa_peringatan`.
- `cargo test --test matriks_uji` menggagalkan build bila proses `Selesai` kurang kategori.
- Test `performa_<id>` hidup di `tests/performa/` dengan `#[ignore]`, dijalankan release terpisah.
- Test tidak boleh mengandaikan nomor id auto-increment (mis. `id = 1`); baca id dari database/respons.

## Migrasi data (Mongo → MariaDB)

- Mongo lama kosong — tidak ada yang dikonversi; Mongo sudah tidak terpakai.
- Bila suatu saat ada data lama untuk dipulihkan: script konversi ada di riwayat git
  (hapus pada commit setelah `ba22016`), jalankan Mongo sesaat via `docker run mongo:7`.
- Sumber kebenaran perilaku = riwayat git aplikasi lama (`apps/api` sebelum commit `d23c967`) dan ringkasannya di `CATATAN/`.
- Konversi harus idempoten; id Mongo tidak dipertahankan; relasi dipetakan ulang lewat kunci alamiah (email, slug, kode).

## Kebersihan kode

- Satu nilai = satu definisi (enum, konst, atau kontrak). Tidak ada nilai berulang.
- Tidak ada fungsi mati dan kode contoh tak terpakai.
- Tanpa N+1: selalu eager loading, hitungan query diuji konstan.
- Fungsi secukupnya: handler tipis, logika multi-langkah di fungsi aksi, tanpa pembungkus.
- Sebelum menulis modul: tinjau kode lamanya, catat temuan di `TUGAS.md`, buat test untuk tiap revisi.
- `cargo clippy --all-targets -- -D warnings` wajib hijau.

## Versi dan tag Git

Setiap push ke GitHub wajib menulis versi dan tag (Semantic Versioning `MAJOR.MINOR.PATCH`):

- **MAJOR** (`1.x.x`): breaking changes, perombakan arsitektur, perombakan tampilan/fitur inti menyeluruh.
- **MINOR** (`x.4.x`): fitur baru yang backwards-compatible.
- **PATCH** (`x.x.2`): perbaikan bug, patch keamanan, optimasi tanpa fitur baru.
- Pra-rilis: `0.1.0-alpha.1`, `0.1.0-beta.2`, `0.1.0-rc.1`; build metadata opsional (`1.0.0+20261211`).
- Mulai `0.1.0` selama pengembangan awal hingga siap rilis publik `1.0.0`.
- Awalan `v` hanya untuk nama tag/judul rilis (`v1.2.0`); di `package.json` tulis angka saja.
- Reset angka kanan saat angka kiri naik: `1.2.5` → `1.3.0`, `1.3.0` → `2.0.0`.
- Repo ini single-branch `main` — tidak ada multi-branch.
