# Catatan — Modul identitas (16 Des 2026)

Status: Berjalan (kode modul selesai dan terverifikasi domain; integrasi terpusat oleh koordinator).
Tanpa migrasi dijalankan, tanpa rute terdaftar, tanpa HTTP feature test — ketiganya item integrasi di bawah.

## Yang dikerjakan

- **Migrasi baru** (`database/migrations/2026_12_16_1100*.rs`, satu perubahan per berkas):
  - `110001_add_identity_columns_to_users_table` — alter `users` scaffold: `google_subject`
    unik nullable, `password_set`, `role` enum(student/mentor/admin) default student,
    `bio` default `''`, `avatar_url` default `''`, `is_active` default true, indeks
    `(role, is_active)`. `email_verified_at` sudah ada dari scaffold, tidak ditambah ulang.
  - `110002_create_auth_otps_table` — `email`, `code_hash`, `purpose` default `register`,
    `expires_at` berindeks, `attempts`, timestamps; unik `(email, purpose)`.
  - `110003_create_email_challenges_table` — `token_hash` unik, `email` berindeks,
    `code_hash`, `name`/`password_hash`/`google_subject` nullable, `user_id` FK nullable
    cascade, `attempts`, `send_count` default 1, `code_expires_at`, `resend_available_at`,
    `expires_at` berindeks; tanpa timestamps (paritas lama).
  - `110004_create_sso_tokens_table` — `token_hash` unik, `user_id` FK cascade,
    `app_id` default `ai-tools`, `expires_at`, `used_at` nullable, `user_agent` default `''`.
  - `password_resets` **tidak dibuat**: framework reset token di cache (`Passwords<T>`),
    dan alur paritas memakai `auth_otps` purpose `reset:<hash>`. `email_verifications`
    juga tidak dibuat (verifikasi framework link bertanda; alur lama challenge kode).
- **Model** (`src/modules/identitas/models/`): `User` (`#[derive(Authenticatable,
  MustVerifyEmail)]`, `password`+`remember_token` `#[serde(skip)]`, enum `Role`, `UserPolicy`
  `manage`/`update_profile`, `UserFactory` + state `unverified`/`mentor`/`admin`/`nonaktif`/
  `pengguna_google`), `AuthOtp`, `EmailChallenge`, `SsoToken`. Scaffold `src/models/user.rs`
  utuh tidak disentuh.
- **Domain murni** (`domain/`, hanya std+jiff+kernel): `sandi` (SHA-256/HMAC-SHA256 std,
  vektor FIPS/RFC4231), `otp` (TTL 600 dtk, maks 5 percobaan, purpose `register`/`reset:`),
  `challenge` (kode 600 dtk, jeda kirim ulang 60 dtk, sesi 1800 dtk, maks kirim 5,
  maks 3 aktif/email, syarat kirim ulang sesi > now+TTL), `sso` (TTL 60 dtk, sekali pakai,
  URL pengembalian), `akun` (normalisasi email, keputusan masuk urutan lama, sandi 8–72 bita,
  nama/bio/avatar, peran publik/admin, paginasi 1–100/20, CSV ekspor ber-quote),
  `google` (keputusan masuk/daftar/taut + kebijakan mode masuk tidak membuat akun).
- **Actions** (`actions.rs`): kirim OTP (upsert, rollback bila email gagal), verifikasi &
  klaim OTP atomik (increment kondisional lalu hapus kondisional), daftar (OTP langsung
  jadi / tanpa OTP jadi challenge tertunda), verifikasi email challenge (klaim atomik;
  cabang tautan Google kondisional / buat akun), kirim ulang kode (update kondisional +
  rollback jumlah kirim bila gagal kirim), minta/periksa/atur ulang pemulihan (jawaban
  generik anti-enumerasi; invalidasi sesi lain via fingerprint hash framework),
  periksa & tandai ganti sandi, profil (`ubah_profil`), admin (daftar `contains`+paginasi,
  ekspor CSV maks 5000, buat student/mentor, ubah peran/status tanpa hapus),
  Google pasca-profil (masuk/taut-challenge/buat akun), SSO terbit & tukar (klaim atomik
  dulu, lalu periksa umur/akun — paritas lama).
- **Handlers** resource-oriented (`handlers/pendaftaran.rs`, `autentikasi.rs`,
  `pengguna.rs`): input `#[laravel::input]` (email lowercase, aturan `password`/
  `one_of`/`unique` seperlunya), handler tipis ke actions. Google memakai
  `ValidRequest` agar cookie nonce terbaca (Request + Valid sekaligus tidak sah).
- **Routes** modul (`routes.rs`): awalan `/auth/*` (password/forgot|reset|reset/verify,
  register/send-otp, register, email/verify, email/resend, GET+POST google, login, logout,
  sso/exchange publik; GET me, PATCH password, POST sso/token di belakang `Authenticate`)
  dan `/users/*` (GET/PATCH me, admin GET/POST, GET export, PATCH {id}). Throttle per
  endpoint mengikuti batas lama. **Belum terdaftar** ke `src/routes/*` (wilayah koordinator).
- **Seeder** modul (`seeder.rs::jalan`): admin awal dari `ADMIN_EMAIL`/`ADMIN_PASSWORD`
  (+`ADMIN_NAME`), `first_or_create` idempoten; dilewati dengan info bila env kosong.
- **Tests**: `tests/identitas/main.rs` + 9 berkas per proses, 50 test domain murni
  (tanpa aplikasi/DB), nama `alur_/sukses_/gagal_/peringatan_<id>` sesuai proses usulan.

## Proses terdaftar usulan (untuk `DAFTAR` identitas + TUGAS.md)

| ID | Nama | Test |
|---|---|---|
| `identitas_otp` | OTP pendaftaran & verifikasi kode sekali pakai | `tests/identitas/identitas_otp.rs` (5) |
| `identitas_daftar` | Pendaftaran akun publik | `identitas_daftar.rs` (5) |
| `identitas_verifikasi_email` | Verifikasi email challenge & kirim ulang kode | `identitas_verifikasi_email.rs` (6) |
| `identitas_masuk` | Masuk & keluar sesi | `identitas_masuk.rs` (5) |
| `identitas_pemulihan_sandi` | Pemulihan kata sandi via kode OTP | `identitas_pemulihan_sandi.rs` (5) |
| `identitas_google` | Masuk, daftar, dan taut akun Google | `identitas_google.rs` (8) |
| `identitas_profil` | Profil sendiri & ganti kata sandi | `identitas_profil.rs` (5) |
| `identitas_admin_pengguna` | Kelola pengguna oleh admin | `identitas_admin_pengguna.rs` (6) |
| `identitas_token_sso` | Token SSO sekali pakai | `identitas_token_sso.rs` (5) |

Semua sudah punya kategori alur/sukses/gagal/peringatan. Kategori `performa_<id>`
(tests/performa, `#[ignore]`) di luar batas sentuh tugas ini — tambahkan koordinator
bila status `Selesai` di matriks_uji dikehendaki.

## Verifikasi

- `cargo check --all-targets`: **exit 0** (seluruh workspace; sempat tertahan galat
  modul katalog saudara yang sedang berjalan, terakhir hijau).
- `cargo test --test identitas`: **exit 0 — 50 passed**. Termasuk vektor SHA-256/HMAC
  di `domain/sandi.rs` (test unit lib) dan kesamaan teks `Role` model vs konstanta domain.
- `cargo clippy --all-targets -- -D warnings`: **identitas bersih (0 penyebutan)**;
  exit total 101 hanya karena galat clippy modul `pengaturan` saudara di luar wilayah
  tugas ini (terakhir terlihat `pengaturan/actions.rs:242`).
- `cargo test --test batas_framework`: hijau (domain tanpa rujukan framework).
- `cargo test --test batas_modul`: **gagal terprediksi** — tabel `auth_otps`,
  `email_challenges`, `sso_tokens` belum punya pemilik di `DAFTAR` (integrasi di bawah),
  ditambah tabel katalog saudara. Pelanggaran impor-diri identitas yang sempat muncul
  sudah diperbaiki (path relatif `super::` di dalam modul; path absolut penuh
  `crate::modules::identitas` di kode sendiri terbaca penjaga sebagai impor modul sendiri).
- **Belum terverifikasi**: HTTP feature test (rute belum terdaftar), actions terhadap DB
  nyata (migrasi belum dijalankan — instruksi melarang `laravel migrate` di tugas ini),
  dan alur Google ujung-ke-ujung (verifikasi token masih kerangka, lihat Keputusan).

## Keputusan + alasan

- **Sesi framework menggantikan JWT+refresh**: tidak ada tabel `refresh_sessions`,
  tidak ada endpoint refresh; login/logout/`update_password` lewat guard sesi.
  Exchange SSO membuat sesi, bukan token. Request unggulan: handler JSON sekarang
  bernama field snake_case (`challenge_id`, `new_password`, `avatar_url`) — ubah kontrak
  lama camelCase tercatat sebagai PERUBAHAN usulan di bawah.
- **`auth_otps` & `email_challenges` jadi tabel sendiri** (keputusan tugas): perilaku
  register tertunda belum cocok dengan `email_verifications` framework (link bertanda
  untuk pengguna yang sudah ada), jadi kedua tabel lama dipertahankan + `sso_tokens`.
- **Hash token/kode = HMAC-SHA256 kunci `APP_KEY`** (tanpa dependensi baru `sha2`):
  implementasi std di domain, teruji vektor. Kode challenge lama memakai HMAC rahasia
  JWT atas `challengeId:code` — setara. Kode OTP lama sha256 polos kini ter-HMAC
  (lebih kuat; satu-satunya perubahan semantik kecil, perilaku luar sama).
  Kode acak 6 digit dari `laravel::str::random` yang disaring digitnya.
  Tanpa `APP_KEY`, actions gagal kategori Sistem alih-alih menyimpan hash tak berahasia.
- **Sandi pakai mekanisme framework**: `hash::make`/`hash::check` (bcrypt); akun Google
  murni menyimpan hash acak + `password_set=false` (paritas lama). Ganti sandi lewat
  `auth.update_password` (sidik jari sesi saat ini segar; sesi lain gugur), lalu flag
  `password_set` ditandai — akun Google murni boleh tanpa sandi lama.
- **Google**: keputusan domain & actions pasca-profil lengkap dan teruji, tetapi
  `verifikasi_credential_google` masih **stub terreasoned** (selalu 503 “Login Google
  belum tersedia”) karena verifikasi ID-token asli butuh klien HTTP + verifikasi JWT
  tidak langsung, dan dependensi baru dilarang tugas ini. TODO tercatat di kodenya.
  `GET /auth/google` + cookie nonce httpOnly sudah paritas. Alternatif arsitektur:
  adopsi alur redirect framework (`social::redirect`/`social::user`) di frontend —
  keputusan koordinator karena mengubah UX Google lama (GIS credential).
- **Email OTP kini teks polos** via `Message` satu-tembak framework (lama HTML);
  isi (kode + umur 10 menit) sama. Pengiriman sengaja `send` (bukan `queue`) karena
  perilaku lama rollback baris OTP bila kirim gagal; tanpa worker pun kode terkirim.
- **Audit admin tidak ditulis**: `users.controller` lama mencatat audit (milik
  `pengaturan`, modul lebih lanjut — identitas tak boleh mengimpornya). Butuh
  event/kontrak kernel; dicatat sebagai integrasi, bukan diam-diam dibuang.
- **`user_id` challenge adalah FK sungguhan** (sebelumnya string Mongo): tautan Google
  yang akunnya terhapus ikut hilang (cascade), sesuai makna relasionalnya.
- Indeks unik `(email, purpose)` pada `auth_otps` (Mongo lama non-unik): upsert OTP
  pendaftaran kini atomik di DB; purpose pemulihan unik per challenge id acak.

## Terblokir

- Tidak ada blocker kode modul. Yang menunggu koordinator: registrasi rute/guard,
  klaim tabel+proses di DAFTAR, migrasi terpusat, dan keputusan Google (GIS vs redirect).
- `cargo clippy` global masih merah oleh modul saudara (pengaturan) saat catatan ini
  ditulis — bukan milik tugas ini.

## Kebutuhan integrasi terpusat (untuk koordinator)

1. **DAFTAR** (`src/modul.rs`, identitas): `tabel = ["auth_otps", "email_challenges",
   "sso_tokens", "users"]` — hapus klaim `email_verifications` & `password_resets`
   (tidak dibuat; lihat Keputusan). Isi `proses` dengan 9 proses di atas. Tanpa ini
   `cargo test --test batas_modul` gagal pada 3 tabel baruku (dan matriks_uji tak
   mengenal proses-proses ini).
2. **Routes**: daftar `routes` modul ke grup **web** (cookie nonce Google & sesi
   mengandaikan grup web) di `src/routes/web.rs`, mis. memanggil
   `app::modules::identitas::routes(route)`. Halaman Inertia login/register/verifikasi
   (auth pages `#[laravel::auth::page(..)]`) adalah pekerjaan frontend terpisah —
   handler JSON modul ini tidak menandainya.
3. **app.rs auth model**: ganti `use crate::models::User` menjadi model modul
   (`crate::modules::identitas::models::User`) pada `auth.session::<model::Users<User>>()`,
   lalu sapu semua rujukan `crate::models::User` lain (middleware Inertia share, test,
   handler scaffold) sebelum model scaffold dihapus/diekspor-ulang. Semua handler
   identitas sudah memakai tipe modul — guard harus sama, kalau tidak `Authenticated`
   tak akan pernah terisi.
4. **Seeder**: panggil `modules::identitas::seeder::jalan()` dari seeder utama,
   dan jalankan migrasi terpusat (`laravel migrate`) sesudah batch modul selesai.
5. **PERUBAHAN paritas** (`tests/paritas_skema.rs`, wilayah koordinator):
   - `refresh_sessions` **sengaja tidak dibuat ulang** — diganti sesi framework
     (+remember cookie); endpoint `auth/refresh` hilang.
   - Kolom camelCase Mongo → snake_case MariaDB (`passwordHash`→`password`,
     `googleSubject`→`google_subject`, `passwordSet`→`password_set`, `avatarUrl`→
     `avatar_url`, `isActive`→`is_active`, dst.; `email_verified_at` sudah dari scaffold).
   - `email_challenges.userId` string → `user_id` FK bigint; `auth_otps` indeks
     `(email,purpose)` tak unik → unik; TTL-index Mongo (`expiresAt`) → kolom biasa
     (kedaluwarsa ditegakkan aplikasi; baris mati dibersihkan saat terakses).
   - Kontrak respons: tanpa `accessToken`/`refreshToken`; field JSON snake_case;
     `sso/exchange` mengembalikan `{user, appId}` + cookie sesi; `sso/token` tetap
     `{token, expiresAt, appId, redirectUrl}`.
   - `email_challenges` & `sso_tokens` tanpa `created_at/updated_at` (paritas bentuk lama).
6. **HTTP feature test** sesudah 1–4: login/logout (acting_as tak cukup — uji attempt
   sungguhan), register→challenge→verify, resend jeda, forgot→verify→reset, admin 403/404,
   SSO terbit→tukar→tukar-ulang gagal, Google 503 kerangka. Tambah `performa_<id>`
   `#[ignore]` di `tests/performa/` bila status Selesai dikehendaki matriks_uji.
7. **Kontrak/audit**: event admin-user untuk modul pengaturan (identitas tak boleh
   mengimpornya) — trait di `src/kernel/kontrak/` + adaptor bila koordinator memutuskan.

## Lanjutan (untuk koordinator / agen berikut)

- Keputusan Google: (a) tambah dependensi verifikasi JWT + ambil sertifikat Google
  untuk mempertahankan GIS credential, atau (b) migrasi tombol Google ke alur redirect
  framework — keduanya menyentuh frontend; domain `google::nilai` dipakai di kedua jalan.
- Aktifkan dua test paritas skema DB yang dilewati fondasi (sumber skema lama) bersama
  entri PERUBAHAN di atas.
- Baris `auth_otps`/challenge kedaluwarsa menumpuk (tiada TTL index): jadwalkan
  pembersihan berkala di modul jadwal/pengaturan bila volume nyata.
