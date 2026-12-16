# Catatan — HTTP feature test modul media + ai + pencarian

Status: selesai. Tiga suite HTTP baru hijau; satu bug load-bearing modul
media diperbaiki minimal (playback konteks kosong). Tidak ada perubahan
rute, migrasi, dependensi, atau test existing.

## Berkas baru / disentuh

- `tests/media_http.rs` — 7 test reguler + 1 `#[ignore]` MinIO lokal.
- `tests/ai_http.rs` — 6 test reguler.
- `tests/pencarian_http.rs` — 4 test reguler + 1 `#[ignore]` ES lokal.
- `src/modules/media/actions.rs` + `handlers/media.rs` (komentar) —
  perbaikan playback di bawah. Modul ai/pencarian: TANPA perubahan kode
  (semua jalur yang diuji sudah berperilaku benar).

## Fake yang dipakai

- **Media — `PenyimpanUji` via `app.swap_as(Arc<dyn Penyimpan>)`**
  (pola docs testing.md "Swapping services"): presign offline berpola
  `https://penyimpan-uji.invalid/<key>?X-Amz-Signature=ujiunggah|ujiunduh`;
  `head` diatur test per skenario (`None` = objek belum ada); `ambil`
  dari peta isi. Test reguler tidak menyentuh MinIO nyata. Satu test
  `#[ignore]` roundtrip MinIO lokal (presign HTTP nyata → PUT klien →
  `complete` → playback, pola `tests/media/presign_minio.rs`) —
  **dijalankan manual dan lulus** di mesin ini (MinIO 127.0.0.1:9000):
  `cargo test --test media_http -- --ignored roundtrip_minio_lokal_http`.
- **AI — HTTP fake framework** (`laravel::http::client::fake()`):
  pola `ai-documents.uji.invalid/*` membalas gaya OpenAI
  `choices[0].message.content` + `usage` nyata (11/7/3 token).
  Relay membaca kredensial via `Env::from_process()` per panggilan
  (process env + `.env`), BUKAN env builder aplikasi — `with_env` pada
  builder tidak berpengaruh ke jalur ini (terbaca di source
  `laravel-rust-core` `config/env.rs`). Karena itu test mengatur
  process env sendiri (`AI_DOCUMENTS_BASE_URL/API_KEY` +
  `AI_MEDICAL_*`); `set_var/remove_var` adalah `unsafe` di edition
  2024, dibungkus satu blok `unsafe` ber-SAFETY-comment dan
  diserialkan oleh `static KUNCI_ENV_AI: Mutex<()>` +
  `#[allow(clippy::await_holding_lock)]` (mutex memang harus melintasi
  await agar env tidak tertimpa test paralel — disengaja).
  Cache kuota tamu memakai store testing apa adanya
  (`CACHE_STORE=memory` dari `src/testing.rs`), pola existing.
- **Pencarian — HTTP fake framework**:
  `client::fake().with("*", client::failed_connection())` membuat
  semua panggilan ES gagal koneksi, sehingga `cari_es` jatuh ke
  `fallback_sql` dan reindex gagal jujur — deterministik tanpa
  bergantung ES lokal hidup/mati (`.env` menunjuk 127.0.0.1:9200).
  Test reindex nyata ke ES lokal hanya sebagai `#[ignore]` terpisah
  (`reindex_es_lokal_nyata`) dan **tidak dijalankan** pada pekerjaan
  ini sesuai batasan tugas.

## Skenario per modul

### Media (`tests/media_http.rs`, 7 lulus + 1 ignored-lulus manual)

1. `presign_avatar_siswa_...` — tamu presign 401; siswa avatar 200
   (`kind`, `expires_in` 900, key berpola `avatar/`, url dari tiruan);
   baris `media` pending milik siswa tercatat di DB.
2. `presign_video_siswa_ditolak_mentor_berhasil` — siswa video 403 dan
   DB kosong; mentor video 200 key `video/...`.
3. `complete_tanpa_objek_404_lalu_berhasil_ready` — presign avatar;
   non-pemilik complete 403; pemilik dengan `head=None` 404 dan baris
   tetap `pending`; setelah `head` ada (2048 byte) complete 200
   `ready` dengan ukuran nyata, DB `ready`.
4. `playback_avatar_...` — pengguna masuk mana pun 200 avatar; tamu 401
   (playback tetap terautentikasi, publik hanya raw).
5. `playback_video_peserta_vs_non_peserta` — peserta 200, non-peserta
   403, mentor pemilik course 200; cabang promo (key ==
   `promo_video_key`, course published) non-peserta 200.
6. `playback_attachment_pemilik_vs_orang_lain` — pemilik 200, orang
   lain 403, mentor pemilik course 200.
7. `raw_avatar_publik_...` — tanpa login 200 `image/png` +
   `cache-control: public, max-age=604800` + isi bytes dari tiruan;
   prefix `video` 422.
8. `roundtrip_minio_lokal_http` (`#[ignore]`) — lihat Fake di atas.

### AI (`tests/ai_http.rs`, 6 lulus)

1. `gagal_kirim_pesan_tanpa_konfigurasi_..._503_...` — env AI kosong:
   buat sesi 200, kirim pesan 503; `ai_messages`/`ai_credit_ledger`/
   `ai_usage_daily` tetap 0 baris; GET sesi 0 pesan; sesi orang lain 404.
2. `sukses_kirim_pesan_dengan_layanan_palsu_...` — env diatur + HTTP
   fake: 200 `assistantText`, breakdown 11/7/3/21, `cost > 0`; tepat
   1 request keluar ke URL uji dengan `Bearer kunci-uji`; pesan
   user+assistant tersimpan; usage 200 `free.usedToday=1`,
   `tokensUsedToday=21`, `costUsedToday > 0`.
3. `kuota_tamu_habis_setelah_lima_pesan_401` — 5 pesan tamu dari satu
   IP 200 (`{reply, guest:true}`), ke-6 401 dan relay tidak dipanggil
   (sent count tetap 5); IP lain masih boleh.
4. `usage_dan_products_dari_endpoint_json` — tamu usage 401; siswa:
   `plan=free`, `canUse`, `free.limit=20`, `usedToday=0`; products
   memuat `topup_25k` (topup, amount/balance/price 25000); pricing
   siswa 403, admin 200 `IDR`.
5. `checkout_topup_katalog_dev_settle_orders_me` — produk asing 404
   tanpa order; checkout `topup_25k` (mock) → dev-settle
   `settlement`, fulfillment tuntas, ledger `purchase`
   25_000_000_000 mikro; orders/me 1 item + `invoiceNumber`.
6. `checkout_subscription_plan_menjadi_langganan_aktif` — plan dibuat
   via model (30 hari/49000) → muncul di products
   (`subscription`, amount=durationDays=30) → checkout snapshot
   `product_amount=30` → dev-settle → `AiSubscription` active, durasi
   tepat 30 hari, `applied_order_ids` memuat order; usage `plan=pro`.

### Pencarian (`tests/pencarian_http.rs`, 4 lulus + 1 ignored tidak dijalankan)

Dataset: 3 kursus published (Rust Dasar gratis 5 siswa beginner kat1;
Rust Lanjutan 50 siswa intermediate kat1; Desain Grafis gratis 10
siswa kat2) + 1 draft 999 siswa.

1. `pencarian_publik_fallback_sql_urut_popular_dan_facet` — publik
   tanpa login, ES fake mati: 200 `source=sql`, total 3 (draft
   tersaring), urut popular 50/10/5, `facets.free=2`, facet kategori
   kat1=2/kat2=1; request `_search` terbukti terkirim ke fake.
2. `pencarian_filter_q_kategori_dan_tingkat` — `q=rust` total 2 urut
   popular; `category_id=kat2` total 1; `difficulty=intermediate`
   total 1.
3. `pencarian_query_asing_dijatuhkan_ke_tanpa_filter` —
   `difficulty=expert`/`sort=acak` berperilaku tanpa filter (total 3),
   BUKAN 422: field `Option` pada `Query<T>` framework bersifat
   lenient (docs validation.md: nilai tak valid dijatuhkan ke
   fallback). Ini perilaku framework yang disengaja lintas modul,
   bukan bug pencarian — test mengunci kontrak teramatinya.
4. `reindex_admin_es_mati_500_nonadmin_403_tamu_401` — tamu 401,
   siswa 403 (handler), admin 500 jujur `Sistem` dari `gagal_es`
   dengan ES fake gagal koneksi; tanpa network ES nyata.
5. `reindex_es_lokal_nyata` (`#[ignore]`) — reindex nyata; TIDAK
   dijalankan (batasan tugas).

## Bug diperbaiki

**Media playback: peserta course selalu 403 (load-bearing).**
Handler playback meneruskan `KonteksRelasi::default()` dan actions
hanya menurunkan kepemilikan dari baris media; cabang domain
video/material/attachment butuh `pemilik_course`/`terdaftar` yang
selalu `false` — peserta (bahkan mentor pemilik course) tertolak.
Reproduksi: test 5 di atas gagal 403 pada peserta sebelum fix.
Perbaikan minimal hanya di `media/actions.rs::playback_url` (+
komentar handler): bila baris media punya `course_id`, turunkan
relasi dari API publik modul dasar — katalog (`Course::find`:
`mentor_id`, status `published`, `promo_video_key == key` → promo)
dan belajar (`apakah_terdaftar`). Arah impor media→katalog/belajar
sesuai DAFTAR; `batas_modul` tetap hijau. Keterbatasan tersisa
(sesuai desain sebelumnya): key legacy tanpa baris media/`course_id`
tetap tidak memperoleh relasi course — perlu backfill `course_id`
saat konversi data.

Tidak ditemukan bug di ai/pencarian pada jalur yang diuji.

## Verifikasi (di `apps/lms`)

- `cargo test --test media_http --test ai_http --test pencarian_http`:
  media 7 passed + 1 ignored; ai 6 passed; pencarian 4 passed +
  1 ignored. Total baru: **17 passed, 2 ignored**.
- Manual ignored MinIO: `roundtrip_minio_lokal_http` **1 passed**.
  Ignored ES (`reindex_es_lokal_nyata`) sengaja tidak dijalankan.
- Regresi: `cargo test --test media --test ai --test pencarian
  --test batas_modul --test batas_framework --test smoke_batch3`
  hijau semua (media 20+1 ignored, ai 29, pencarian 14,
  batas_modul 12, batas_framework 3, smoke_batch3 1).
- `cargo clippy --test media_http --test ai_http --test pencarian_http
  -- -D warnings`: bersih (termasuk await-holding-lock yang
  di-allow beralasan di atas). `rustfmt --edition 2024 --check` pada
  kelima berkas sentuh: bersih.
- **Catatan luar (bukan berkas tugas ini):** `cargo clippy
  --all-targets -- -D warnings` masih merah pada SATU titik milik
  agen paralel guard peran: `tests/guard_peran.rs:12` (clippy
  `Ok`+`?` unneeded). Target-target lain termasuk ketiga suite ini
  bersih; file itu tidak disentuh sesuai batasan.

## Belum ter-cover

- Media: presign `complete-thumbnail` HTTP (klaim antrean; job
  thumbnail memang belum ada), playback `certificates`/`material`
  lewat HTTP (domainnya sudah teruji di `tests/media`), promo pada
  course draft (harus 403 — cabang `course_published` belum
  diasertikan negatif di HTTP), key legacy tanpa baris media,
  ukuran nyata tak sah pada complete (422 domain; jalur aktifnya
  sama dengan test head-None).
- AI: relay `medical` (kredensialnya diatur di helper yang sama, tapi
  skenario HTTP-nya belum), konsumsi debit saldo 402 (kuota gratis
  belum habis di test ini), pesan tamu tanpa konfigurasi (503 +
  kuota tetap terpakai seperti lama), ubah pricing admin (PUT),
  checkout HTTP tanpa login 401 (tercover tak langsung via usage),
  webhook Midtrans bertanda tangan (wilayah pembayaran/smoke batch 3).
- Pencarian: jalur ES hidup (hanya `#[ignore]`), pagination
  page/limit di luar bawaan, `free_only`, filter bahasa,
  highlight ES, pemutus sirkuit terbuka langsung dari cache
  (pola `katalog_web`), sinkron per-kursus terjadwal.
- Role guard rute baru agen paralel (admin/mentor middleware) belum
  ada saat suite ini ditulis selain gerbang existing; test user
  dibuat sesuai peran via factory (`Role::Mentor/Admin/Student` +
  `is_active: true`, pola `tests/katalog_web.rs`).
