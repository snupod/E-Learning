# Catatan — Integrasi batch 1 (identitas + pengaturan + katalog)

Status: terintegrasi dan terverifikasi (migrasi jalan, seeder idempoten, seluruh test hijau).
Proses-proses batch 1 berstatus `Berjalan` di `TUGAS.md` (bukan `Selesai`: test performa
suite + HTTP feature test belum ada).

## Yang dikerjakan

- **`src/modul.rs` DAFTAR**: identitas `tabel = ["auth_otps", "email_challenges",
  "sso_tokens", "users"]` + 9 proses; pengaturan tabel tetap + 7 proses; katalog
  tabel `+= "coupon_courses", "quiz_questions"` + 5 proses.
  `TABEL_TIDAK_DIBUAT_ULANG += ("refresh_sessions", "diganti sesi framework
  (+remember cookie); tidak ada endpoint refresh")`.
- **Routes**:
  - Identitas → grup **web** (`src/routes/web.rs`, sebelum fallback): cookie nonce
    Google dan sesi mengandaikan grup web.
  - Pengaturan + katalog → grup **api** (`src/routes/api.rs`): seluruh handler
    keduanya mengembalikan `Json<...>` (tidak ada Inertia/view/redirect), dan
    docs `routing.md` menempatkan API JSON stateless di grup api dengan prefix
    `/api` — cocok dengan kontrak lama NestJS di bawah `/api`.
  - Katalog `routes.rs`: rute `/mentor/*` dan `/admin/*` kini dibungkus
    `Authenticate` (publik tetap terbuka).
- **`src/app.rs`**: `auth.session` kini memakai
  `crate::modules::identitas::models::User`.
- **Sapuan `crate::models::User` → model identitas** (hanya field `id` yang
  dipakai; model identitas superset): handler pengaturan
  (`halaman.rs`, `audit.rs`), seluruh handler katalog (9 berkas + `mod.rs`),
  dan — hanya baris impornya, tanpa perubahan logika — policy katalog
  (`models/course.rs`, `article.rs`, `coupon.rs`) agar tipe aktor policy sama
  dengan tipe guard. Handler pengaturan `halaman.rs` kini juga mengisi
  `actor_role` audit dari `aktor.role.sebagai_str()` (sebelumnya `""`).
- **Halaman `verify_email` framework** (`src/routes/web.rs`): model guard
  identitas meng-derive `MustVerifyEmail`, sehingga validator boot testing
  menuntut handler `#[laravel::auth::page(verify_email)]` untuk rute
  `GET /verify-email/{id}/{hash}`. Ditambah mengikuti contoh docs
  `verification.md` (`EmailVerification::verify` lalu redirect intended).
  Perbaikan terkecil yang tidak menyentuh model modul; alur verifikasi utama
  tetap challenge kode identitas dan tidak ada pengirim tautan framework.
- **Seeder utama** (`database/seeders/mod.rs`): memanggil
  `identitas::seeder::jalan()` lalu `katalog::seeder::katalog()`. User test
  bawaan dipertahankan lewat factory model identitas, diubah menjadi
  `first_or_create` agar `db:seed` aman diulang.
- **PERUBAHAN paritas** (`tests/paritas_skema.rs`): entri kolom dari ketiga
  CATATAN modul dalam format `(tabel, "lama:jenis", "baru:jenis")` yang sudah
  ada. Perbedaan non-kolom (tanpa token di respons, TTL→kolom biasa,
  `site_pages`→`pages`, sentinel `''`→NULL, slug suffix numerik) dicatat
  sebagai komentar di atas `PERUBAHAN` karena formatnya hanya memuat pasangan
  kolom. Dua test paritas DB tetap dilewati: sumber skema lama adalah
  collection Mongo, folder migrasi PHP lama tidak ada sehingga pembaca helper
  tidak pernah aktif — tidak diaktifkan di integrasi ini.
- **Clippy**: `tests/katalog/katalog_status_kursus.rs` — rantai
  `then_some(...).unwrap_or(...)` di test performa diganti `if/else` biasa
  (semantik identik).
- **`TUGAS.md`**: 21 baris proses batch 1 (status `Berjalan`; alur/sukses/
  gagal/peringatan ✓ terbukti dari nama fungsi test; performa `-` — test
  `performa_katalog_*` ada tetapi `#[ignore]` di `tests/katalog/`, bukan suite
  `tests/performa/`, sehingga scanner matriks_uji tidak menghitungnya).
  Baris utama skema/model/auth/katalog naik ke `Berjalan`.

## Migrasi

`laravel migrate` menjalankan **17 berkas batch 1 tanpa gagal pada percobaan
pertama** — tidak ada perbaikan file migrasi yang diperlukan. Urutan FK
aman: alter `users` dulu, lalu tabel identitas, pengaturan, katalog sesuai
nomor berkas. `laravel db:seed` dijalankan berulang kali (termasuk dua kali
berturut-turut) selalu sukses; seeder identitas melewatkan diri dengan info
karena `ADMIN_EMAIL`/`ADMIN_PASSWORD` belum diatur.

## Verifikasi (semua di `apps/lms`)

- `laravel migrate`: 17 migrasi batch 1 jalan; ulangan berikutnya
  "No pending migrations found".
- `laravel db:seed` ×2+: sukses, idempoten.
- `cargo test`: **164 passed, 0 failed, 5 ignored** (5 = performa katalog).
  Termasuk `batas_modul` (12), `batas_framework` (3), `matriks_uji` (16),
  `paritas_skema` (8), identitas (50), pengaturan (32), katalog (36).
- `cargo clippy --all-targets -- -D warnings`: hijau.
- `cargo fmt --check`: hijau.
- `laravel route:list`: rute identitas (`/auth/*`, `/users/*`), pengaturan
  (`/api/pages/*`, `/api/contact`, `/api/health`, `/api/admin/*`), katalog
  (`/api/categories|articles|courses`, `/api/mentor/*`, `/api/admin/*`), dan
  `/verify-email/{id}/{hash}` muncul.

## Keputusan + sisa pekerjaan

- **Grup api untuk katalog/pengaturan bersifat sementara**: grup api stateless
  (docs `session.md`: tidak memulai sesi), sedangkan extractor
  `Authenticated<User>` kedua modul bertumpu pada guard sesi. Route terdaftar
  dan ter-compile, tetapi perilaku auth sesi di grup api harus dibuktikan
  dengan HTTP feature test; jalan keluarnya RequestGuard token stateless atau
  pemindahan rute ter-autentikasi ke grup web/Inertia.
- **Guard peran halus belum ditegakkan**: katalog mentor/admin hanya
  `Authenticate`. `Pelaku.admin` di handler admin katalog masih paksa `true`;
  approval/featured/kategori/artikel/kupon admin hanya mensyaratkan masuk.
  Pengaturan admin sama (hanya `Authenticate`). Perlu middleware/policy peran
  (`mentor`/`admin`) dari model identitas.
- **Belum ada HTTP feature test batch 1**: handler→actions terhadap MariaDB
  nyata belum di-smoke-test via HTTP (hanya route:list + migrasi + seeder).
- **Kontrak lintas modul belum dibuat** (`src/kernel/kontrak/` masih kosong):
  counter kursus (belajar/sosial), nama mentor untuk DTO publik (identitas;
  kini fallback `"Mentor"`), presign media, tugas MCQ/duplikat assignment
  (belajar), event audit admin-user identitas→pengaturan, validasi kupon oleh
  pembayaran.
- **Google masih stub**: `verifikasi_credential_google` selalu 503; keputusan
  GIS-credential vs redirect framework menunggu koordinator/frontend.
- **Sanitasi HTML artikel belum diterapkan** (`content_body` katalog disimpan
  apa adanya; risiko XSS — putuskan sanitizer crate atau sanitasi frontend).
- **Halaman auth Inertia** (login/register/notice) belum dibuat; handler
  `verify_email` di web.rs hanya memenuhi validator framework.
- **Env baru pengaturan** (dokumentasikan di `.env` contoh oleh koordinator;
  `.env` di luar batas sentuh): `ES_NODE`, `S3_ENDPOINT`, `MAILPIT_URL`,
  `CONTACT_EMAIL_TO`, `THROTTLE_CONTACT_LIMIT` (semua opsional).
- **`tests/performa/`**: pindahkan `performa_katalog_*` ke sana (atau buat
  suite performa batch 1) bila status `Selesai` dikehendaki matriks_uji.
- Scaffold `src/models/user.rs` masih ada dan tidak lagi dipakai guard;
  hapus setelah tidak ada rujuan tertinggal. Pembersihan terjadwal baris
  OTP/challenge kedaluwarsa juga belum ada.

## Terblokir

- Tidak ada blocker integrasi. Semua sisa di atas adalah pekerjaan batch
  berikut/keputusan koordinator, bukan kegagalan verifikasi.
