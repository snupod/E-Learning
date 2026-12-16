# Catatan — Modul pencarian (ES + fallback SQL)

Status: selesai diisolasi (domain + actions + handlers + routes lokal + test
domain). Belum terdaftar ke grup rute/jadwal utama — itu tugas integrasi
(butir "Kebutuhan integrasi"). Tanpa tabel baru.

## Yang dikerjakan

- **`domain/` murni** (hanya std + kernel):
  - `kueri.rs` — `PermintaanPencarian` → `PermintaanNormal` (bawaan
    page 1/limit 12, trim kata kosong, maks 120 karakter, jendela
    10.000 persis lama), `KueriEs` (spesifikasi `buildSearchBody` lama
    bertipe, `Hash+Eq`) dengan cabang urutan lama (`popular` → jumlah
    siswa; ada kata & bukan `newest` → skor; selain itu tanggal buat),
    dan `SaringanFallback` (spesifikasi saringan SQL lama: published +
    kategori/gratis/tingkat/bahasa + kata pada judul/ringkasan, urut
    populer/terbaru).
  - `dokumen.rs` — `FaktaKursusDokumen` → `DokumenIndeks` persis
    `IndexedCourse` lama, termasuk bawaan: mata uang `IDR`, mentor
    `Mentor`, kategori `-`, tingkat `beginner`, bahasa `id`, gratis dari
    harga nol, id kategori sebagai teks.
  - `pemutus.rs` — pemutus sirkuit murni: 3 gagal beruntun membuka
    30 detik (cap waktu ms dipasok pemanggil), sukses mereset,
    kegagalan setelah jendela lewat membuka lagi (port persis).
  - `indeks.rs` — nama versi `{alias}-v-{ms}-{sufiks}` (bentuk lama
    persis), topologi bawaan (1 shard/0 replika/`1s`), interval valid
    (>= 1000 ms, selain itu 1 jam), dan `PROPERTI_INDEKS` 20 properti
    pemetaan lama persis (judul/ringkasan/deskripsi `indonesian` +
    `course_search`, `thumbnailKey` tak terindeks, dll).
- **`actions.rs`**:
  - `cari_kursus(&permintaan, penyimpan)` — normalisasi → cek pemutus →
    ES (`POST /{alias}/_search`, timeout 5 dtk, tanpa retry seperti
    lama) → sukses mereset pemutus; gagal mencatat dan jatuh ke
    `fallback_sql`. Kartu hasil meniru bentuk lama (camelCase,
    `highlight` apa adanya, `hasThumbnail`, `thumbnailUrl` presigned
    lewat kontrak `dyn Penyimpan` TTL 3600; presign gagal → tanpa
    tautan, perilaku lama).
  - Fallback SQL memakai **model publik katalog** (`Course::query`):
    total + baris halaman (offset/limit, urut persis lama) + facet
    (hitung per kategori dari daftar id kategori tersaring, jumlah
    gratis dari hitungan harga nol). Nama kategori lewat
    `katalog::actions::kategori_berdasarkan_id` (satu kueri per batch).
  - `reindex_penuh()` — kunci cache → buat indeks versi baru
    (definisi lama: analisis Indonesia + sinonim `ajar, latih`,
    pemetaan strict) → stream kursus terbit per 200 (`chunk_by_id`)
    → bulk NDJSON (`_bulk`, content-type `application/x-ndjson`;
    `errors:true` atau non-2xx = gagal) → refresh → tukar alias
    (`remove` alias lama + `remove_index` warisan bernama alias +
    `add` write index) → hapus indeks versi lama sebest-effort.
    Gagal di tengah: alias lama tetap aktif, indeks target dibersihkan
    hanya bila terbukti bukan pemegang alias. Mengembalikan jumlah.
  - `sinkronkan_satu_kursus(course_id)` — terbit: `PUT _doc` dengan
    `refresh=wait_for&require_alias=true`; selain itu/tidak ada:
    `DELETE _doc` (404 dianggap berhasil). Untuk event kemudian.
  - `ping()` — `GET /` node; dipakai bila pengaturan ingin mengecek ES
    (pengaturan sudah punya probe sendiri; ini hanya disediakan).
  - `sinkronkan_berkala()` — reindex penuh untuk jadwal; kegagalan
    ditelan dengan peringatan sekali per masa gagal (perilaku lama).
  - `interval_sinkron_ms()` — baca `ES_SYNC_INTERVAL_MS` tervalidasi.
- **`handlers/pencarian.rs` + `routes.rs`**: `GET /search/courses`
  publik (query divalidasi: kata maks 120, tingkat/bahasa/sort
  `one_of`, page >= 1, limit 1–50; `free_only` teks `"true"` seperti
  pola katalog), `POST /admin/search/reindex` (`Authenticate`, peran
  admin ditegakkan di handler via `Role::Admin`). Belum didaftarkan.
- **`jadwal.rs`**: `jadwalkan(&mut Schedule)` mendaftarkan
  `sinkronkan_berkala` bernama `pencarian-sinkron` +
  `without_overlapping`, frekuensi dari env (<= 1 menit → tiap menit;
  < 60 menit → cron `*/n`; 60 → hourly; kelipatan jam → cron jam).
  Belum dipanggil dari jadwal utama.
- **Test** `tests/pencarian/` (14 test, murni tanpa ES/DB): alur
  params→kueri→saringan, dokumen lengkap/bawaan, cabang urutan ES,
  gagal jendela halaman/kata kepanjangan, saringan fallback, pemutus
  (terbuka/reset/jendela berakhir), nama versi, definisi indeks,
  properti indeks.

## Keputusan

- **Tanpa dependensi baru.** ES dibicarai lewat HTTP client framework
  (`laravel::http::client`) REST biasa: `_search`, `_bulk`, `_aliases`,
  `_alias`, `_refresh`, `_doc`. Timeout per panggilan 5 detik (lama).
- **Keadaan pemutus di cache framework** (store `database` sesuai
  `.env`), bukan memori proses: dibagi antarproses dan tidak hilang
  saat restart sesaat; sebagai gantinya kunci `pencarian:reindex`
  juga di cache sehingga reindex tidak berjalan ganda lintas proses
  (lama: mutex proses + janji bersama). Umur simpanan pemutus sehari.
- **Sinkron berkala = reindex penuh**, bukan sinkron parsial — sama
  seperti `reconcileAutomatically` lama. Sinkron per-kursus hanya
  lewat `sinkronkan_satu_kursus` (jalur event).
- **Fallback facets dihitung di Rust** dari daftar id kategori
  tersaring + hitungan harga nol. Lama memakai agregasi Mongo; hasil
  setara, biayanya sebanding ukuran himpunan tersaring (bukan seluruh
  katalog). Urutan keranjang kategori: id menaik (lama tak tentu).
- **Nama mentor selalu `Mentor`** — sama seperti kartu katalog Rust
  yang sudah ada: tidak ada kontrak identitas untuk nama mentor, dan
  tugas modul ini hanya boleh menyentuh API/model publik katalog +
  kontrak penyimpan. Dokumen lama membawa nama mentor sungguhan;
  pencarian berdasarkan nama mentor karena itu selalu cocok hanya
  pada kata "Mentor" sampai kontrak itu ada (deviasi tercatat).
- **`source` fallback bernilai `"sql"`** (lama `"mongodb"`). Jalur ES
  tetap `"elasticsearch"`.
- **Parameter query snake_case** (`category_id`, `free_only`) mengikuti
  konvensi handler modul Rust lain, dengan `#[serde(alias)]` camelCase
  lama (`categoryId`, `freeOnly`) sebagai toleransi. Respons kartu
  tetap camelCase persis lama (kontrak frontend lama).
- **Facet kategori tanpa kategori** (`category_id` kosong) tidak
  dibuatkan keranjang; lama mengelompokkan `_id` apa adanya.
- **Audit `search.reindex` lama belum ditulis** (kontrak audit
  pengaturan belum tersedia untuk modul ini) — lihat integrasi.

## Temuan dari kode lama

- Interval sinkron lama memakai **reindex penuh** tiap siklus; bawaan
  kode 1 jam, tetapi `.env.example` lama mengisi
  `ES_SYNC_INTERVAL_MS=60000` (1 menit) — di `.env` lms saat ini
  variabel ES belum ada sama sekali. Integrator perlu memutuskan:
  1 menit berarti rebuild penuh tiap menit (perilaku contoh lama).
- ES lama diam bila mati: pencarian jatuh ke Mongo, sinkron berkala
  hanya memperingatkan sekali. Port mempertahankan keduanya.
- `q` pada jalur ES mencari judul/ringkasan/deskripsi/kategori/mentor;
  jalur fallback hanya judul/ringkasan (regex case-insensitive). Paritas
  dipertahankan apa adanya, termasuk selisih ini.

## Kebutuhan integrasi

1. **Rute**: daftarkan `pencarian::routes` ke grup api di
   `src/routes/api.rs` (menjadi `GET /api/search/courses` publik dan
   `POST /api/admin/search/reindex` terautentikasi).
2. **Jadwal**: panggil `crate::modules::pencarian::jadwal::jadwalkan(schedule)`
   dari fungsi `#[schedule::tasks]` di `src/console/mod.rs` (store
   cache bersama sudah database, cocok untuk `without_overlapping`).
3. **DAFTAR proses** di `src/modul.rs` (tabel tetap `[]`), usulan:
   `pencarian_kursus` ("Cari kursus: ES + pemutus + fallback SQL") dan
   `pencarian_reindex` ("Reindex versi + alias + sinkron berkala") —
   test modul ini sudah memakai kedua id tersebut. `TUGAS.md`:
   dua baris proses baru + baris utama pencarian `Berjalan`.
4. **Event `course_changed`**: pasang listener untuk event perubahan
   kursus katalog (published/unpublished/enrolled/review-updated lama)
   yang memanggil `pencarian::actions::sinkronkan_satu_kursus(course_id)`
   (best-effort; kegagalan dicatat, sinkron berkala menyusul).
5. **Audit**: tulis audit `search.reindex` dari handler admin bila
   kontrak audit pengaturan lintas modul tersedia (lama menulis
   actor+jumlah).
6. **Env** (belum ada di `.env` lms): `ES_NODE` (bawaan
   `http://127.0.0.1:9200` bila kosong — mengikuti konfigurasi lama),
   `ES_INDEX_COURSES` (bawaan `lms-courses`), `ES_SYNC_INTERVAL_MS`
   (bawaan 3600000; contoh lama 60000), `ES_SHARDS` (1),
   `ES_REPLICAS` (0), `ES_REFRESH_INTERVAL` (`1s`).
7. **Paritas skema**: tidak ada tabel baru — tidak perlu entri
   `PERUBAHAN`. Beda non-kolom yang tercatat: `source` fallback
   `sql`, nama mentor selalu `Mentor`, parameter snake_case.

## Verifikasi (di `apps/lms`)

- `cargo check --all-targets`: hijau.
- `cargo clippy --all-targets -- -D warnings`: hijau (nol di berkas
  pencarian; sempat satu error `is_multiple_of` di `jadwal.rs` dan
  diperbaiki).
- `cargo test --test pencarian`: 14 passed.
- `cargo test --test batas_modul`: asersi milik pencarian lulus
  (tidak menyebut tabel modul lain, arah impor benar); suite tetap
  merah karena modul ai milik agen paralel batch 3 (impor diri
  absolut + tabel migrasinya belum terdaftar di DAFTAR) — bukan
  berkas pencarian. ES hidup tidak diperlukan test modul ini.

## Terblokir

- Tidak ada blocker modul pencarian. Sisa di atas adalah pekerjaan
  integrasi (butir "Kebutuhan integrasi") dan perbaikan agen paralel
  pada modul ai.
