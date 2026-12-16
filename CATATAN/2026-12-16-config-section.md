# Catatan — Pembacaan env modul ke config section framework (16 Des 2026)

Status: selesai. Semua situs pembacaan env modul/adaptor yang bisa lewat
config framework kini membaca section config, sehingga test bisa
meng-inject nilai lewat `with_envs` builder aplikasi. Blocker lama
(webhook Midtrans bertanda tangan valid tak bisa diuji HTTP) teratasi dan
terbukti oleh test baru. Tersisa 4 situs `from_process`/`std::env` dengan
alasan eksplisit di bawah.

Pola (docs `configuration.md` versi terpasang 0.3.0): struct
`#[derive(laravel::config::Section)]` di `src/config/` dengan field
`#[env("NAMA")]`; section **terdaftar sendiri** lewat inventory dan
dibaca saat aplikasi dibuat — "You don't need to register the section"
(configuration.md, Your own configuration sections). Karena itu `src/app.rs`
**tidak disentuh**: registrasi di `app.rs` memang tidak ada dalam pola
framework (scaffold `config/services.rs::Sentry` pun tak diregistrasi).
Terverifikasi di sumber framework: `ApplicationBuilder::try_create`
menerapkan `env.set(env_vars)` (semua `with_envs`/`with_env`) **sebelum**
`Config::from_env` + `config.discover("app", &env)`, jadi section derived
melihat override test. Pembacaan di actions/factory memakai
`laravel::config().section::<T>()` (configuration.md: "Elsewhere … read it
from the configuration with `section`"), preseden existing di
`identitas/actions.rs::kunci()`.

## Tabel audit (16 situs awal)

| # | Situs awal | Kunci env | Tujuan |
|---|-----------|-----------|--------|
| 1 | `adaptor/penyimpan.rs` — `Env::from_process()` di factory `daftar_penyimpan_s3` + `env_teks` | S3_BUCKET, S3_REGION, S3_ENDPOINT, S3_PUBLIC_ENDPOINT, S3_FORCE_PATH_STYLE, S3_ACCESS_KEY, S3_SECRET_KEY | section `Penyimpanan` |
| 2 | `modules/pembayaran/actions.rs` — `konfigurasi()` | MIDTRANS_SERVER_KEY, MIDTRANS_IS_SANDBOX, PAYMENTS_MOCK, PAYMENTS_APP_URL, PAYMENTS_EXPIRY_HOURS, PLATFORM_FEE_PERCENT, AI_APP_URL, APP_ENV, APP_URL | section `Pembayaran` + `Ai` (AI_APP_URL) + section framework `app` (APP_ENV/APP_URL) |
| 3 | `modules/ai/actions.rs` — `env_u64`/`env_teks` (`Env::from_process()` per panggilan) | AI_FREE_DAILY_MESSAGES, AI_MAX_MESSAGES_PER_SESSION, AI_SERVICE_TIMEOUT_MS, AI_DOCUMENTS_BASE_URL/API_KEY, AI_MEDICAL_BASE_URL/API_KEY | section `Ai` |
| 4 | `modules/pencarian/actions.rs` — `konfigurasi()` | ES_NODE, ES_INDEX_COURSES, ES_SHARDS, ES_REPLICAS, ES_REFRESH_INTERVAL | section `Pencarian` |
| 5 | `modules/pencarian/actions.rs` — `interval_sinkron_ms()` | ES_SYNC_INTERVAL_MS | **residu** `Env::from_process` (registrasi jadwal; lihat bawah) |
| 6 | `modules/media/actions.rs` — `ttl_dari_env()` (`std::env::var`) | S3_UPLOAD_TTL_SEC, S3_PLAYBACK_TTL_SEC | section `Penyimpanan` |
| 7 | `modules/pengaturan/actions.rs` — `env_kosong()` | CONTACT_EMAIL_TO, ES_NODE, S3_ENDPOINT, MAILPIT_URL | section `Probe` (CONTACT_EMAIL_TO, MAILPIT_URL); ES_NODE/S3_ENDPOINT dari section `Pencarian`/`Penyimpanan` |
| 8 | `modules/pengaturan/routes.rs` — `batas_kontak()` | THROTTLE_CONTACT_LIMIT | **residu** (registrasi rute) |
| 9 | `modules/pengaturan/handlers/halaman.rs` — `batas_kontak_web()` | THROTTLE_CONTACT_LIMIT | **residu** (registrasi rute) |
| 10 | `modules/identitas/seeder.rs` — `std::env::var` | ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD | section `Identitas` |
| 11 | `modules/identitas/actions.rs` — `terbitkan_token_sso` | AI_APP_URL | section `Ai` |
| 12 | `modules/identitas/actions.rs` — `verifikasi_credential_google` | GOOGLE_CLIENT_ID | **residu** `std::env` (lihat bawah) |
| 13 | `modules/identitas/handlers/autentikasi.rs` — `konfigurasi_google` | GOOGLE_CLIENT_ID | **residu** `std::env` |
| — | `src/console/**`, `src/http/**` | — | tidak ada situs (grep bersih) |

Catatan audit: helper `env_teks`/`env_u64`/`env_kosong`/`ttl_dari_env`
dihapus; logika fallback lama (trim, kosong→bawaan, filter `>0`) dipindah
ke pemetaan section→struct internal modul, bukan diubah perilakunya.

## Section dibuat (`src/config/`, didaftarkan di `src/config/mod.rs`)

Semua `#[derive(Debug, Clone, Section)]` mengikuti pola scaffold
`services.rs::Sentry`; field opsional bertipe `Option<T>` (kosong di
`.env` = tak terisi, sesuai semantik `Env::value` framework).

- `pembayaran.rs` — `Pembayaran`: `server_key: String` (default ""), `sandbox: bool` (default true), `mock: bool` (default false), `app_url: Option<String>`, `expiry_jam: Option<i64>`, `fee_persen: Option<f64>`.
- `ai.rs` — `Ai`: `app_url`, `documents_base_url`, `documents_api_key`, `medical_base_url`, `medical_api_key`, `service_timeout_ms: Option<u64>`, `free_daily_messages: Option<u64>`, `max_messages_per_session: Option<u64>`.
- `pencarian.rs` — `Pencarian`: `node`, `index_courses`, `shards: Option<u64>`, `replicas: Option<u64>`, `refresh_interval`.
- `penyimpanan.rs` — `Penyimpanan`: `bucket`, `region`, `endpoint`, `public_endpoint`, `force_path_style: bool` (default false), `access_key`, `secret_key`, `upload_ttl_sec: Option<u64>`, `playback_ttl_sec: Option<u64>`.
- `probe.rs` — `Probe`: `mailpit_url`, `contact_email_to`.
- `identitas.rs` — `Identitas`: `admin_name`, `admin_email`, `admin_password`.

Tidak dibuat: field `MIDTRANS_CLIENT_KEY` — kunci itu tidak dibaca kode
mana pun di `src/` maupun `resources/` (field mati); tetap didokumentasikan
di `.env.example`.

## Perubahan per berkas

- `src/config/mod.rs` — deklarasi 6 modul baru.
- `src/modules/pembayaran/actions.rs` — `konfigurasi()` membaca section
  `Pembayaran`/`Ai` + `config.app` (env/url); helper `env_teks` dihapus.
- `src/modules/ai/actions.rs` — `batas_harian`/`maks_pesan_sesi`/`kredensial`
  membaca section `Ai`; `env_u64`/`env_teks` dihapus.
- `src/modules/pencarian/actions.rs` — `konfigurasi()` membaca section
  `Pencarian`; `interval_sinkron_ms()` tetap `Env::from_process` (residu).
- `src/modules/media/actions.rs` — TTL dari section `Penyimpanan`.
- `src/modules/pengaturan/actions.rs` — email kontak dari `Probe`;
  probe health dari `Pencarian`/`Penyimpanan`/`Probe`; `env_kosong` dihapus.
- `src/modules/pengaturan/routes.rs`, `handlers/halaman.rs` — throttle
  kini `Env::from_process().get::<String>(…)` (sebelumnya `std::env::var`,
  yang buta terhadap `.env` file); tetap residu (lihat bawah).
- `src/modules/identitas/seeder.rs` — dari section `Identitas`.
- `src/modules/identitas/actions.rs` — SSO `AI_APP_URL` dari section `Ai`.
- `src/adaptor/penyimpan.rs` — factory `daftar_penyimpan_s3` dari section
  `Penyimpanan`; `buat_disk` menerima section + endpoint terpilih.
- `src/app.rs` — **tidak berubah** (section derived ter-discovery sendiri).
- `tests/pembayaran_http.rs` — test webhook valid baru (di bawah).
- `tests/ai_http.rs` — mutex process-env dihapus (di bawah).
- `.env.example` — lihat bawah. `.env` tidak disentuh nilainya.

## Bukti webhook valid (`tests/pembayaran_http.rs`)

Test baru `sukses_webhook_pembayaran_bertanda_tangan_valid_settlement_terapply`
dengan builder khusus:

```rust
fn aplikasi_webhook_valid() -> Application {
    app::testing::configure()
        .with_envs([("MIDTRANS_SERVER_KEY", SERVER_KEY_UJI), ("MIDTRANS_IS_SANDBOX", "true")])
        .create()
}
```

Order `pending` dibuat via model (gateway nyata tak dipanggil), signature
dihitung dengan `tanda_tangan_untuk` dari domain pembayaran memakai server
key yang sama dengan `with_envs`, lalu `POST /api/payments/webhook`
(publik). Hasil: respons `handled: true`, dan settlement ter-apply
terkonfirmasi baca ulang DB — `payments.status = settlement`,
`settled_at` terisi, `fulfillment_pending = false`, enrollment
`source = purchased`, ledger gross 75.000 / fee 10% / net 67.500, invoice
`nomor_invoice(order_id)`. Test lama (signature salah → 403, dev-settle,
dsb.) tetap hijau di aplikasi bawaan.

## Konversi ai_http

Tiga test relay tak lagi memakai process env + mutex `KUNCI_ENV_AI`
(`set_var` unsafe + `await_holding_lock` hilang): dua test sukses memakai
builder `aplikasi_ai_terkonfigurasi()` (`with_envs` AI_DOCUMENTS_*/AI_MEDICAL_*),
test 503 memakai aplikasi bawaan (tanpa kunci AI di `.env`). Keenam test
ai_http hijau; relay kini per-aplikasi sehingga aman paralel.

## .env.example

- `SESSION_DRIVER=redis`, `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`
  (sebelumnya `database`), `DB_CONNECTION=mysql` +
  `DATABASE_URL=mysql://root@127.0.0.1:3306/lms` dengan komentar alternatif
  skema `mariadb://` untuk driver database.
- Blok kunci baru dari `.env` nyata + audit: `S3_*` (termasuk
  `S3_UPLOAD_TTL_SEC`/`S3_PLAYBACK_TTL_SEC`), `MIDTRANS_*`,
  `PAYMENTS_MOCK`/`PAYMENTS_APP_URL`/`PAYMENTS_EXPIRY_HOURS`,
  `PLATFORM_FEE_PERCENT=10`, `ES_*` (termasuk SHARDS/REPLICAS/REFRESH),
  `AI_*` (relay, timeout, kuota, `AI_APP_URL`), `ADMIN_*`,
  `GOOGLE_CLIENT_ID`, `MAILPIT_URL`, `CONTACT_EMAIL_TO`,
  `THROTTLE_CONTACT_LIMIT`. Nilai contoh generik/kosong — tidak ada secret
  dari `.env` yang disalin. `.env` sendiri tidak diubah.

## Perilaku berubah halus (semantik framework, bukan logika modul)

- Nilai numerik/bool tak valid kini tercatat sebagai problem env dan
  aplikasi menolak start (sebelumnya fallback diam-diam). Nilai valid
  tidak berubah; bool framework juga menerima `1/on/yes/off/no`.
- `APP_ENV` tak terisi → `production` (default framework), dulu selain
  literal `"production"` dianggap non-production. `APP_URL` tak terisi →
  `http://localhost` (default framework) menggantikan fallback lama
  `http://localhost:5173` pada callback Snap — hanya jalur dev tanpa
  `APP_URL` sama sekali; `APP_URL` framework sudah tanpa trailing slash.

## Residu yang masih `from_process`/`std::env` (4 situs)

1. `THROTTLE_CONTACT_LIMIT` — `pengaturan/routes.rs::batas_kontak` dan
   `pengaturan/handlers/halaman.rs::batas_kontak_web`: limit throttle
   ditetapkan saat **registrasi rute**, ketika context config aplikasi
   belum ada (`laravel::config()` panic di luar context; terbukti oleh
   temuan jadwal di bawah). Plumbing `&Config` ke signature rute ada di
   luar batas tugas ini (rute tak boleh diubah).
2. `ES_SYNC_INTERVAL_MS` — `pencarian/actions.rs::interval_sinkron_ms`:
   dipanggil `pencarian/jadwal.rs::jadwalkan` dari macro
   `#[schedule::tasks]` di `console/mod.rs`, juga saat konfigurasi
   aplikasi. Percobaan awal lewat `laravel::config().section()` membuat
   **seluruh suite panic** ("can only be used inside the application") —
   dikembalikan ke `Env::from_process` dengan alasan yang sama. Callback
   terjadwalnya sendiri (reindex) berjalan dalam context dan membaca
   section `Pencarian` seperti biasa.
3. `GOOGLE_CLIENT_ID` — `identitas/actions.rs::verifikasi_credential_google`
   dan `identitas/handlers/autentikasi.rs::konfigurasi_google`:
   `tests/google_http.rs` (di luar batas tugas ini) mengatur client id
   lewat `std::env::set_var` per-request; konversi ke section akan
   mematahkannya sampai test itu diubah ke builder `with_envs`. Follow-up:
   ubah `google_http.rs` ke `#[laravel::test(app = …with_envs)]`, lalu
   kedua situs ini ke section `Identitas` (tambah field `google_client_id`).

## Verifikasi (`apps/lms`)

- `cargo test --test pembayaran_http --test ai_http`: pembayaran **3 passed**
  (termasuk webhook valid baru), ai **6 passed**.
- `cargo test` (semua): **393 passed, 0 failed** (38 suite termasuk
  doc-tests; `ignored` existing apa adanya). Suite terkait yang menyentuh
  situs berubah ikut hijau: media, pencarian, pengaturan, identitas/google.
- `cargo clippy --all-targets -- -D warnings`: bersih.
- `cargo fmt --check`: bersih.

Blocker terbuka: residu `GOOGLE_CLIENT_ID` di atas (butuh sentuh
`tests/google_http.rs`, di luar batas tugas). Tidak ada blocker lain;
nilai `.env`, logika bisnis, migrasi, dan rute tidak berubah.
