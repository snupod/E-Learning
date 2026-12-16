# Driver sesi/cache/queue vs MariaDB lokal (2026-12-16)

Blocker `CATATAN/2026-12-16-web-integrasi.md` butir 6 ditutup lewat `.env`
default baru: **redis** untuk sesi, cache, queue. Semua driver diuji empiris
ke MariaDB 13.1.2 (`Mariadb`, root/root, db `lms`) dan Redis lokal
(`127.0.0.1:6379`, tanpa password) nyata — bukan tebakan konfigurasi.

## Akar masalah (bug dialek, bukan kode aplikasi)

SQL persis saat reproduksi `.env` lama (`SESSION_DRIVER=database`,
`DATABASE_URL=mysql://...`), semua rute web 500:

```text
You have an error in your SQL syntax; ... near 'as `excluded` on duplicate
key update `user_id` = `excluded`.`user_id`, ...'
(Connection: mysql, Driver: MySQL, SQL: insert into `sessions` (...)
values (null, ?, ?, ?, ?, ?) as `excluded` on duplicate key update ...)
location=laravel-rust-0.3.0\src\session\database.rs:97
```

- Skema DSN `mysql://` → framework memilih dialek **MySQL**: upsert memakai
  alias baris `as excluded` (sintaks MySQL 8). MariaDB menolak sintaks itu.
- Test framework sendiri (`tests/database_query_builder.rs`,
  `mariadb_upserts_read_the_new_values_with_values`) membuktikan dialek
  **MariaDB** memakai `values(col)` — dipilih bila skema DSN `mariadb://`.
- Jadi server MariaDB yang dideklarasikan sebagai MySQL = dialek salah.
  Ini keterbatasan pemetaan DSN→dialek framework; tak ada perbaikan kode
  aplikasi yang sah dalam batas tugas ini (kode framework hanya dibaca).

## Matriks terbukti (server nyata, login nyata)

User smoke: `smoke.driver@example.com` (id 8, admin) dibuat lewat
`db:seed` dengan `ADMIN_EMAIL`/`ADMIN_PASSWORD` env proses (seeder modul
identitas, password sengaja tak dicatat di sini). Bukti per sel =
`GET /` 302, `GET /login` 200, `POST /auth/login` 200 + cookie sesi,
`GET /belajar` 200, `GET /auth/me` 200 — kecuali sel gagal.

### Sesi (`SESSION_DRIVER`)

| Driver | Hasil | Bukti |
|---|---|---|
| `database` + `mysql://` | **GAGAL total** | Semua rute 500, SQL `as excluded` di atas |
| `database` + `mariadb://` | LOLOS penuh | Login 200, `/belajar` 200, `/auth/me` 200 |
| `redis` | LOLOS penuh | Sama; kunci sesi muncul di Redis DB0, TTL ±7200 dtk |
| `memory` | LOLOS penuh | Sama (satu proses; hilang saat restart — untuk test) |
| `cookie` | LOLOS penuh | Sama (batas ±4 KB + tak bisa direvoke, docs `session.md`) |
| `file` | LOLOS penuh | Sama |

### Cache (`CACHE_STORE`)

Diuji lewat perintah harness sementara `uji:cache`
(`put` lalu `get`, marker unik per sel; lihat catatan metode di bawah):

| Store | Hasil | Bukti |
|---|---|---|
| `database` + `mysql://` | **GAGAL** | `put` error SQL `as excluded` sama persis (`cache` table) |
| `database` + `mariadb://` | LOLOS | `UJI_CACHE balik=Some("ok-...") cocok=true` |
| `redis` | LOLOS | `cocok=true`; kunci `laravel_cache_uji-driver:probe` di Redis DB1 |
| `memory` | (default test) | Dipakai harness test framework; tak diuji via HTTP di sini |

### Queue (`QUEUE_CONNECTION`)

Aplikasi **belum punya satu pun job** (`grep Queueable` di `src/` = nihil;
email invoice pembayaran dikirim sinkron via scheduler, bukan job).
Pembuktian push→worker jujur dilakukan dengan harness perintah+job
sementara `src/console/uji_driver.rs` (`uji:job` dispatch job bermarker,
`queue:work --stop-when-empty`), **lalu dihapus** — `mod.rs` console
dipulihkan, build ulang bersih, tak ada sisa di diff akhir.
Nama job `app::console::uji_driver::UjiDriverJob` hanya hidup selama uji.

| Connection | Hasil | Bukti |
|---|---|---|
| `database` (skema `mysql://`) | LOLOS | Dispatch id tercatat, baris `jobs`=1 berisi marker; worker log `UJI_JOB_HANDLE marker=q-db-mysql-1`; sesudahnya `jobs`=0, `failed_jobs`=0 |
| `database` (skema `mariadb://`) | LOLOS | Sama, marker `q-db-mariadb-1` |
| `redis` | LOLOS | Kunci `queues:{default}` (+`:payloads`, `:notify`) di DB0; handle jalan; list & payloads kosong sesudahnya |
| `redis` + job gagal disengaja | LOLOS | `failed_jobs`=1 (insert plain, tak kena bug upsert); baris uji dibersihkan |

## Pilihan default (`.env` sekarang)

```ini
SESSION_DRIVER=redis
CACHE_STORE=redis
QUEUE_CONNECTION=redis
```

Alasan: terbukti jalan end-to-end (smoke final di bawah); satu dependensi
eksternal yang memang sudah jadi bagian lingkungan dev (container `Redis`);
docs menyarankan DB terpisah per-evaporasi — terpenuhi apa adanya:
sesi+queue di Redis DB0 (`REDIS_DB=0`), cache di DB1 (`REDIS_CACHE_DB=1`),
jadi `cache:clear` tak menyentuh sesi. Kunci `REDIS_*` **tak perlu diubah**:
`REDIS_URL=redis://127.0.0.1:6379` (tanpa password) sudah selaras container.

### Alternatif terbukti (tidak dipilih sebagai default)

Satu baris `DATABASE_URL=mariadb://root:root@127.0.0.1:3306/lms` saja
memperbaiki **sesi database + cache database** sekaligus (login penuh
lolos di kedua sel mariadb di atas), dan queue database memang sudah jalan
di kedua skema. Tetap tidak dipilih karena tugas menetapkan default ke
driver yang terbukti (redis) dan meminta jalur DSN dilaporkan sebagai
alternatif. Rekomendasi terpisah untuk koordinator: pertimbangkan skema
`mariadb://` sebagai perbaikan akar-kelas — semua jalur upsert lain
(termasuk `upsert` model di masa depan) ikut sembuh, bukan hanya
sesi/cache redis yang menghindarinya. Belum teruji: `migrate:fresh`
dari nol lewat skema `mariadb://` (skema DB saat ini sudah terpasang;
koneksi + query interaktif terbukti).

## Smoke final (butir 4 tugas)

`.env` default, **tanpa override env proses apa pun** (`ENVPAIRS=` kosong),
`serve --port 8140` (port bawaan 8000 sedang ditempati aplikasi lain di
mesin ini — cookie `arjuna_insight_session`; pola sama seperti smoke
web-integrasi yang memilih 8123), lalu server dimatikan (port bebas):

```text
GET /                 -> 302  Location: /courses
GET /login            -> 200
GET /courses          -> 200
GET /belajar (tamu)   -> 302  Location: /login
POST /auth/login      -> 200  {"user":{"id":8,"email":"smoke.driver@example.com",...}}
Cookie                -> laravel_session terbit (nilai tak dicatat)
GET /belajar (auth)   -> 200
GET /auth/me          -> 200
```

Worker dengan `.env` final: `queue:work --stop-when-empty` →
`Processing jobs from redis:default`, exit 0 (antre kosong; eksekusi job
nyata dibuktikan di matriks queue dengan konfigurasi redis yang sama).

## Verifikasi lain

- `cargo test`: **386 passed, 0 failed, 8 ignored**, exit 0 — hijau dengan
  `.env` baru. Aman karena `src/testing.rs` memaksa override test
  (`SESSION_DRIVER=memory`, `CACHE_STORE=memory`, `QUEUE_CONNECTION=sync`);
  tak ada penyesuaian testing yang perlu/terjadi.
- `cargo clippy --lib --bins -- -D warnings`: exit 0.
  `cargo clippy --all-targets -- -D warnings` merah **hanya** oleh
  `tests/guard_peran.rs:12` (`needless_question_mark`) — berkas agen
  paralel sesi ini, bukan berkas yang disentuh tugas ini.
- Berkas disentuh tugas ini: `.env` (3 baris driver) + catatan ini.
  Harness `uji_driver.rs` dibangkitkan dan dihapus lagi; `src/console/mod.rs`
  pulih persis semula.

## Sisa risiko

1. **Kelas bug upsert belum sembuh di `mysql://`.** Jalur upsert mana pun
   (sesi/cache database bila dikembalikan, `upsert` model mendatang) tetap
   500 di MariaDB selama DSN ber-skema `mysql`. Obat permanen = skema
   `mariadb://` (keputusan koordinator) atau perbaikan deteksi
   server/dialek di framework (laporkan sebagai bug framework: DSN
   `mysql://` ke server MariaDB menghasilkan SQL MySQL-8 yang ditolak).
2. **Redis kini wajib.** Redis mati = sesi, cache, queue mati bersamaan;
   tak ada failover terkonfigurasi. `CACHE_STORE=failover` ada, tapi
   primanya database — yang justru rusak di `mysql://` — fallback-nya
   memory per-proses; tidak dipilih.
3. **`.env.example` belum diubah** (di luar batas berkas tugas): contoh
   clone baru masih membawa `SESSION_DRIVER=database` +
   `CACHE_STORE=database` + DSN postgres scaffold, akan menabrak bug yang
   sama. Koordinator perlu menyelaraskannya.
4. **Queue di aplikasi masih kosong**: tak ada job produksi yang mengantre;
   bukti queue di sini memakai job harness sementara. Job nyata pertama
   (mis. email invoice queued) tetap pekerjaan modul pemiliknya.
   Queue `database` juga terbukti — bila koordinator lebih suka DB,
   `QUEUE_CONNECTION=database` aman tanpa uji ulang.
5. **Kunci sesi redis berawalan `laravel_cache_`** di DB0, berbagi DB dengan
   kunci queue `queues:{default}` — tak ada tabrakan teramati selama uji;
   dicatat karena nama awalan itu tak intuitif.
6. Port 8000 mesin dev ini terpakai aplikasi lain; smoke final memakai
   8140 tanpa mengubah satu pun nilai `.env`.
