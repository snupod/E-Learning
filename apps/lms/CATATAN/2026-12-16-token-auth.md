# Catatan — Token API bearer untuk web AI (16 Des 2026)

Status: selesai di wilayah tugas ini; migrasi BELUM dijalankan ke DB dev
(`laravel migrate` terlarang di tugas ini — koordinator menjalankan terpusat
sebelum endpoint dipakai server dev nyata).

## Latar & kontrak

Web AI (aplikasi terpisah) punya login sendiri yang terhubung ke akun LMS —
bukan redirect login LMS. LMS menerbitkan bearer token dari kredensial, lalu
panggilan API aplikasi AI memakai `Authorization: Bearer <token>`.

Path final terverifikasi `cargo run -- route:list`:

| Method | Path | Handler |
|---|---|---|
| POST | `/api/auth/token` | `token::terbitkan` |
| DELETE | `/api/auth/token` | `token::cabut` |
| GET | `/api/auth/me` | `pengguna::saya` (handler sama dengan `/auth/me` sesi grup web) |
| GET/POST/… | `/api/ai/sessions…`, `/api/ai/billing…` | tidak berubah path; grup terautentikasi kini di belakang guard token |

Bentuk respons terbit (200): `{token, token_type:"Bearer",
user:{id,name,email,role}}` — persis empat field user. Salah kredensial 401
`{message: "Email atau password salah"}`; bentuk salah 422 validator;
akun nonaktif dengan sandi benar 403 (urutan `domain::akun::keputusan_masuk`
yang sama dengan login sesi). Cabut: 200 `{success:true}`.

## Yang dikerjakan

- **Migrasi baru** `2026_12_16_190001_create_api_tokens_table`: `id`, `user_id`
  FK `users` cascade, `name` default `ai-web`, `token_hash` unik,
  `last_used_at` nullable, `expires_at` nullable, timestamps. Tidak dijalankan
  ke DB dev.
- **Domain** `domain/token_api.rs` (murni jiff+std): `NAMA_BAWAAN="ai-web"`,
  `PANJANG_TOKEN=64`, `nama_token()` (kosong → bawaan), `valid()` (belum
  expired; batas tepat = kedaluwarsa), `perlu_sentuh()` (jeda 60 detik).
  3 test unit di berkas yang sama.
- **Model** `models/api_token.rs` (`ApiToken`, timestamps) + re-export di
  `models/mod.rs`.
- **Actions** (akhir `actions.rs`, pola token SSO existing):
  `hash_token_api()` pub(crate) = HMAC-SHA256 label `api-token` kunci
  `APP_KEY` via `domain::sandi` std-only (hex 64; tanpa dependensi baru),
  `terbitkan_token(user, name)` (acak 64 karakter `laravel::str::random`,
  simpan hash, kembalikan plaintext sekali), `cabut_token(token_hash)`
  (hapus baris, idempoten). Daftar token tidak diekspos.
- **Guard** `guard.rs`: `#[singleton] ApiTokens` impl
  `RequestGuard<User = models::User>`. Bearer → hash → cari `api_tokens` →
  cek `valid()` + akun aktif → sentuh `last_used_at` bila lewat jeda 60 dtk.
- **Handler** `handlers/token.rs` baru (+ `pub mod token;`): input
  `{email, password, name?}` (`#[validate(anyone)]`, email lowercase),
  kredensial diperiksa `Auth::validate` (tanpa membuat sesi), respons persis
  kontrak. `routes_token(route)`: POST di-throttle
  `Throttle::per_minute(5).bucket("identitas-token-terbit")` (pola login),
  DELETE + GET `/auth/me` di belakang `Authenticate::via::<ApiTokens>()`.
- **Registrasi**: `src/routes/api.rs` memanggil `routes_token(route)` — satu
  baris. Prefix di dalam fn adalah `/auth/...`; grup api framework menambah
  `/api` (terbukti di route:list).
- **AI**: `src/modules/ai/routes.rs` — kedua grup terautentikasi API
  (sessions, billing) kini `Authenticate::via::<ApiTokens>()`; rute tamu
  publik dan halaman web AI (`routes_halaman`, grup web sesi) tidak diubah.
- **`src/modul.rs`**: satu baris — `api_tokens` masuk tabel identitas.
- **`package.json`**: satu baris — `dev:server` kini
  `cargo run -- serve --port=8123` (port dev permanen LMS; 8000 dipakai
  aplikasi lain pengguna).
- **Tests** `tests/token_auth.rs` (6): salah kredensial 401 (dan nol baris);
  benar → token + DB hash ≠ plaintext (hex 64) + `last_used_at` tersentuh +
  `/api/auth/me` bearer 200; bearer akses `/api/ai/sessions`, tanpa bearer
  dan bearer palsu 401; cabut tanpa bearer 401, dengan bearer 200 lalu token
  mati 401; kedaluwarsa (baris DB `expires_at` lampau) 401; validasi 422;
  cookie sesi web tetap dikenal di `/auth/me`, `/api/auth/me`, dan
  `/api/ai/sessions` (login nyata, pola smoke_grup).

## Keputusan

- **Fallback sesi lewat guard sesi framework, bukan baca kunci sesi mentah.**
  Tanpa bearer, guard mendelegasi ke `request.user::<User>()` bila request
  punya ekstensi sesi. Framework menyimpan id di sesi sebagai
  `_auth.web` (`Stored{id, fingerprint}`; konstanta publik
  `USER_ID_KEY="_auth.web.id"`), tetapi membaca id mentah akan melewati
  pemeriksaan fingerprint sandi framework (sesi lama gugur sesudah ganti
  sandi). Delegasi mempertahankan perilaku guard sesi persis (fingerprint +
  remember cookie), dan grup api sudah memasang `EncryptCookies` +
  `StartSession` di app.rs sehingga sesi terbaca di sana. Bearer yang
  disajikan tetapi tidak sah **tidak** jatuh ke sesi (401) — kredensial yang
  disajikan adalah kredensial request itu. Fallback sesi tidak menambah
  filter `is_active` (paritas guard sesi existing); jalur bearer menolak
  akun nonaktif karena penerbitan token adalah login kredensial.
- **Token terbitan tanpa kedaluwarsa bawaan** (`expires_at` null): hidup
  sampai dicabut lewat DELETE. Kolom ada untuk kebijakan rotasi kelak;
  `valid()` menegakkannya bila terisi. Ini juga alasan test kedaluwarsa
  mengisi baris DB manual.
- **Hash = HMAC-SHA256 label `api-token`** (bukan SHA-256 polos), mengikuti
  pola existing `hash_token` untuk token SSO/challenge: hex 64 dari domain
  std-only, kunci `APP_KEY`; label berbeda supaya hash antarjenis token
  tidak tertukar.
- **`GET /api/auth/me` adalah endpoint grup api baru** dengan handler
  `pengguna::saya` yang sama; rute sesi `/auth/me` grup web tidak diubah.
  Latar tugas menyebutnya "sudah ada (sesi)" — yang sudah ada adalah
  `/auth/me` grup web; di grup api belum ada, jadi didaftarkan di
  `routes_token` di belakang guard yang sama. Bearer dan cookie sesi
  keduanya diterima di sana.
- **Throttle POST token** meniru login sesi: 5/menit per bucket route
  (`identitas-token-terbit`), bukan counter manual di handler.

## Verifikasi (semua dijalankan sesi ini)

Server dev dari `target/debug` tidak dimatikan/disentuh; proses `lms`
terverifikasi tetap hidup sesudah seluruh verifikasi. Build kami memakai
`CARGO_INCREMENTAL=0` di sisi kami saja karena satu percobaan `route:list`
awal menabrak ICE incremental rustc (dep-graph) akibat dua build berbagi
`target/debug` yang sama — bukan galat kode; percobaan berikut hijau.

- `cargo check --all-targets`: exit 0 (juga sesudah `rustfmt` file sentuh).
- `cargo clippy --all-targets -- -D warnings`: exit 0 (global).
- `cargo test --test token_auth`: **6 passed**.
- `cargo test --test ai_http --test identitas_http`: **6 + 9 passed**
  (regresi guard AI & sesi identitas; `acting_as` lama tetap jalan karena
  framework melewati guard bila user sudah preset — jalur bearer nyata
  dibuktikan token_auth).
- `cargo test --lib token_api`: **3 passed** (domain murni).
- `cargo test --test batas_modul --test batas_framework`: **12 + 3 passed**
  (tabel `api_tokens` tepat satu pemilik; impor ai → identitas ke modul
  lebih dasar).
- `cargo run -- route:list`: path persis seperti tabel Kontrak di atas.

## Lanjutan untuk koordinator

1. Jalankan migrasi terpusat (`laravel migrate`) — tabel `api_tokens`
   belum ada di DB dev; harness test memigrasi skema test sendiri sehingga
   test hijau bukan bukti DB dev ter-migrasi.
2. Bila proses baru hendak didaftarkan di `DAFTAR` identitas (usulan id
   `identitas_token_api`), tugas ini sengaja hanya menambah tabel —
   pendaftaran proses + kategori matriks_uji di luar izin sentuh tugas ini.
3. Kebijakan umur token (rotasi/`expires_at` saat terbit) bila diinginkan:
   satu perubahan di `terbitkan_token` + domain; hari ini null selamanya
   sampai dicabut.
