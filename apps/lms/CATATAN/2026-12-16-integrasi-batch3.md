# Catatan — Integrasi batch 3 (pembayaran + ai + pencarian)

Status: terintegrasi dan terverifikasi (13 migrasi jalan, seeder aman,
seluruh test hijau termasuk smoke end-to-end baru). Proses-proses batch 3
berstatus `Berjalan` di `TUGAS.md` (bukan `Selesai`: belum ada HTTP feature
test per modul selain smoke integrasi, suite performa batch 3 belum ada,
guard peran halus belum ditegakkan).

## Yang dikerjakan

- **`src/modul.rs` DAFTAR**: pembayaran tabel `+= "earnings_ledger"` + 7
  proses; ai tabel = 8 tabel migrasi 180001–180008 persis + 7 proses
  `ai_*`; pencarian `+= 2` proses (`pencarian_kursus`,
  `pencarian_reindex`), tabel tetap `[]`. Semua `Berjalan` di `TUGAS.md`
  (16 baris proses baru; kategori mengikuti nama test nyata — `ai_tamu`
  tanpa `sukses_*`, `pencarian_reindex` tanpa `alur_*`/`gagal_*`).
- **Rename id proses** `pembayaran_checkout_ai` → `pembayaran_ai_checkout`
  (modul.rs, TUGAS, 5 nama fungsi test di
  `tests/pembayaran/pembayaran_checkout_ai.rs`): guard `matriks_uji`
  menggagalkan build bila satu id berawalan id proses lain
  (`pembayaran_checkout`), membuat id usulan agen pembayaran tidak bisa
  dipakai berdampingan. Nama berkas test tidak berubah.
- **Routes**: `pembayaran::routes`, `ai::routes`, `pencarian::routes`
  didaftarkan ke grup **api** (`src/routes/api.rs`). Webhook Midtrans
  `POST /api/payments/webhook` publik: grup api hanya memasang
  `EncryptCookies` + `StartSession` (keputusan batch 2, tanpa
  `Authenticate` global); `route:list -v` membuktikan middleware webhook
  hanya keduanya, dan smoke membuktikan webhook tanpa cookie mencapai
  verifikasi tanda tangan actions (403 "Signature webhook tidak valid",
  bukan gerbang auth).
- **Kontrak `PemenuhOrderAi`**: singleton
  `#[singleton(as = dyn PemenuhOrderAi)]` → `PemenuhAiModul` didaftarkan di
  `src/app.rs` (pola `PengirimSosial` batch 2). Rekonsiliasi semantik di
  bawah. API publik baru pembayaran `daftar_order_ai_saya(user_id) ->
  Hasil<Vec<OrderAiRingkas>>` (maks 20, terbaru dulu, + nomor invoice,
  field camelCase padanan `ordersMine` lama); `ai::actions::orders_me`
  yang tadinya stub galat kini memanggilnya dan membalas
  `{ "items": [...] }` (paritas controller lama).
- **Jadwal** (`src/console/mod.rs`): `pencarian::jadwal::jadwalkan(schedule)`
  sesuai pola modulnya (tanpa tumpang tindih, interval dari
  `ES_SYNC_INTERVAL_MS`); dua tugas pembayaran tiap 60 detik
  (`every_minute` + `without_overlapping`, nama eksplisit):
  `pembayaran-email-invoice` → `kirim_email_invoice_tertunda(20)`,
  `pembayaran-rekonsiliasi` → `rekonsiliasi_pending(50)`. Wrapper tipis
  mencatat galat sebagai warning (actions idempoten; putaran berikut
  mencoba lagi — pola yang sama dengan `sinkronkan_berkala` pencarian).
  `schedule:list` menampilkan keempat tugas.
- **Env `.env`**: `MIDTRANS_SERVER_KEY=`/`MIDTRANS_CLIENT_KEY=` (kosong =
  mode mock), `MIDTRANS_IS_SANDBOX=true`, `PLATFORM_FEE_PERCENT=10`,
  `ES_NODE=http://127.0.0.1:9200`, `ES_INDEX_COURSES=lms-courses`,
  `ES_SYNC_INTERVAL_MS=3600000` ditambahkan (sebelumnya belum ada).
- **PERUBAHAN paritas** (`tests/paritas_skema.rs`): entri kolom pembayaran
  dari usulan CATATAN pembayaran (dengan `platform_fee_percent:float`
  mengikuti kolom `double` nyata) dan entri ai dari skema Mongo lama +
  migrasi nyata (pesan tertanam → `ai_messages`, produk tertanam → tabel
  produk, float → mikro-IDR, `date` string → DATE, `refund-race` resmi
  enum); perbedaan non-kolom ketiga modul sebagai komentar di atas
  `PERUBAHAN` mengikuti preseden batch 1–2.

## Rekonsiliasi kontrak AI (temuan data nyata + keputusan)

Kedua agen menulis paralel dengan semantik berbeda; kode checkout nyata
diperiksa di dua generasi:

- **Snapshot `ai_orders.product_amount` = `ProdukDto.amount`**, dan
  `amount` berbeda per jenis (lama `ai-billing.service.ts:301,700-702`;
  baru `produk_dari` + `panggil_mulai_checkout` ai):
  - `subscription`: `amount = duration_days` rencana (lama baris 301;
    baru `amount: p.duration_days`), `price` = harga + pajak.
  - `topup` katalog: `amount` = nominal saldo yang dikreditkan,
    `price` = harga bayar (bisa beda, mis. promo).
  - `topup_custom`: `amount == price == gross == nominal` yang diminta
    pengguna.
- **`applySettlement` lama** (`ai-billing.service.ts:837-846`):
  subscription diperpanjang sebesar `product.amount` (= productAmount
  snapshot); topup dikreditkan `productId == 'topup_custom' ?
  grossAmount : product.amount` — dengan override snapshot di baris
  824–832, `product.amount` untuk topup katalog = `order.productAmount`.
- **Keputusan**:
  1. `durasi_hari` subscription tetap berasal dari **snapshot
     `product_amount`** di sisi pembayaran (`durasi_hari_ai` yang sudah
     ada) — bukan resolusi live `ai_subscription_plans.duration_days` di
     sisi ai. Alasan: data nyata membuktikan snapshot memang menyimpan
     durasi, dan snapshot kebal perubahan rencana setelah checkout
     (harga/durasi plan berubah tidak mengubah order lama). Resolusi live
     per `item_id` justru akan salah untuk order lama. Smoke membuktikan
     durasi 30 hari dari snapshot (`product_amount == 30` → langganan
     tepat 30 hari).
  2. `jumlah_bruto` untuk topup **diperbaiki** di
     `pembayaran::actions::penuhi_order_ai`: tadinya selalu
     `gross_amount`; kini topup = `order.product_amount` (nominal kredit,
     termasuk custom yang amount-nya = gross), subscription =
     `gross_amount` (informasi saja; sisi ai mengabaikannya — sesuai
     docstring kontrak kernel). Perubahan satu cabang match + komentar.
- Kedua laporan agen dengan demikian terbukti setengah benar: pembayaran
  benar soal durasi (bukan tebakan — snapshot), ai benar soal stub soal
  jumlah topup-priced≠amount (kini diperbaiki); klaim ai bahwa sisi
  pembayaran masih stub sudah tidak berlaku saat integrasi (agen
  pembayaran paralel sudah me-resolve kontrak nyata).

## Perbaikan load-bearing saat smoke: pola mutasi-dulu `update!`

Smoke pertama gagal: dev-settle HTTP balas 200 tetapi `ai_orders` tetap
`pending`, ledger kosong. Investigasi (probe terisolasi di test,
dihapus setelah bukti):

- **Akar**: builder `model.update()` membandingkan nilai setter dengan
  nilai field struct **saat ini**. Pola agen pembayaran di semua situs
  `update!` — mutasi field struct dulu, tangkap ke lokal, lalu setter
  dengan nilai yang sama — menghasilkan UPDATE tanpa kolom (no-op
  senyap, tetap `Ok`). Probe: tanpa mutasi → tersimpan; mutasi dulu +
  setter nilai sama → tidak tersimpan.
- **Perbaikan** (`src/modules/pembayaran/actions.rs`, 17 situs):
  nilai baru dihitung di lokal **tanpa** memutasi struct, `update!`
  dijalankan, baru field struct disamakan untuk pemakaian in-memory
  sesudahnya. Situs: klaim/selesai/bersih lease fulfillment (payment +
  AI), webhook payment + AI, dev-settle payment + AI, kedaluwarsa paksa,
  sinkron gateway (`last_synced_at`), klaim email + tandai
  terkirim/gagal, bayar/tolak payout. Tanpa perubahan logika lain.
  Situs ai bersih (tidak ada pola ini) dan tidak disentuh.
- **Perbaikan model** (`src/modules/ai/models/ledger.rs`,
  `pemakaian.rs`): tambah `#[model(table = "...")]` eksplisit —
  `AiCreditLedger` terinferensi `ai_credit_ledgers` (tabel nyata
  `ai_credit_ledger`; smoke: "Table doesn't exist" dari jalur
  fulfillment) dan `AiUsageDaily` terinferensi jamak-`ies` (tabel nyata
  `ai_usage_daily`). Pola sama dengan override `EarningsLedger` batch 3.
  Ini satu-satunya sentuhan model modul, murni nama tabel.

## Migrasi

`laravel migrate` menjalankan **13 berkas batch 3 tanpa gagal pada
percobaan pertama** (pembayaran 170001–170005, ai 180001–180008) —
**tidak ada file migrasi yang perlu diperbaiki** (termasuk 180003
`unique()` sebelum `references()` dan 180005 kolom `date` + hanya
`created_at`). Ulangan: "No pending migrations found". `laravel
db:seed`: sukses (idempoten; seeder identitas melewatkan diri karena
`ADMIN_EMAIL`/`ADMIN_PASSWORD` belum diatur, seperti batch 1–2).

## Smoke end-to-end

`tests/smoke_batch3.rs` (pola `smoke_grup.rs`, cookie login sungguhan):
user factory → login web → webhook tanpa cookie ditolak tanda tangan
(actions) → `POST /api/ai/billing/checkout {productId: topup_25k}`
(mode mock, snapshot `product_amount=25000`, status pending) →
`POST /api/ai/billing/dev-settle` → assert order `settlement`,
`fulfillment_pending=false`, ledger `purchase` `delta_micro =
25_000_000_000` → buat plan `pro_monthly_smoke` (30 hari) via model ai →
checkout + dev-settle subscription → assert `product_amount == 30`
(snapshot durasi) dan langganan `expires-started == 30 hari` persis +
`applied_order_ids` memuat order → `GET /api/ai/billing/orders/me`
memuat kedua order dan nomor invoice. **Hijau** dan ikut suite.

## Verifikasi (semua di `apps/lms`)

- `laravel migrate`: 13 migrasi batch 3 jalan; ulangan "No pending
  migrations". `laravel db:seed`: sukses.
- `cargo test`: **329 passed, 0 failed, 6 ignored** (5 performa katalog
  lama + 1 roundtrip MinIO). Rincian: lib 8, ai 29, api 1,
  batas_framework 3, batas_modul 12, belajar 40, identitas 50, katalog 36,
  matriks_uji 16, media 20, paritas_skema 8, pembayaran 39,
  pencarian 14, pengaturan 32, smoke_batch3 1, smoke_grup 1, sosial 18,
  welcome 1.
- `cargo clippy --all-targets -- -D warnings`: hijau.
- `cargo fmt --check`: hijau.
- `laravel route:list`: rute pembayaran (`/api/payments*`, webhook,
  `/api/admin/payments`, `/api/admin/payouts*`, `/api/invoices/{id}/pdf`),
  ai (`/api/ai/sessions*`, `/api/ai/billing/*`, `/api/ai/guest/message`),
  pencarian (`/api/search/courses`, `/api/admin/search/reindex`) muncul
  tanpa konflik. `laravel schedule:list`: inspire + pencarian-sinkron
  (hourly) + dua tugas pembayaran (`* * * * *`).

## Keputusan + sisa pekerjaan

- **Guard peran halus belum ditegakkan**: rute admin/mentor pembayaran,
  ai (pricing), pencarian (reindex) hanya `Authenticate`; handler/actions
  menegakkan peran sebatas yang sudah ada (`pelaku` membaca `Role` asli,
  reindex menolak non-admin di handler, pricing admin di actions). Perlu
  middleware/policy peran sebelum produksi (sisa batch 1–2 yang sama).
- **HTTP feature test batch 3 belum ada** selain smoke integrasi:
  checkout kursus + webhook bertanda tangan benar, payout admin, PDF,
  relay/sesi ai HTTP, pencarian HTTP (ES hidup/fallback) belum diuji
  HTTP menyeluruh. Test modul batch 3 saat ini domain murni + smoke.
- **Halaman Inertia** batch 1–3 belum dibuat; grup api bersesi adalah
  jembatan sampai halaman itu ada.
- **Konversi data Mongo → MariaDB** belum dikerjakan (dry-run kink):
  termasuk `ai_orders`/ledger/invoice lama. Semantik snapshot
  `product_amount` di atas adalah kontrak yang harus dihormati konversi.
- **Job thumbnail/PDF render sertifikat** tetap sisa batch 2; PDF invoice
  pembayaran adalah penulis minimal buatan sendiri (sudah terpasang).
- **Event `course_changed` → pencarian** belum dipasang (sinkron
  per-kursus `sinkronkan_satu_kursus` tersedia; kini hanya reindex
  berkala yang berjalan). Audit `search.reindex` juga belum ditulis
  (kontrak audit pengaturan belum tersedia untuk pencarian).
- **Lintasan `mutate-then-update!` di modul lain**: pola yang sama
  terbukti no-op senyap di pembayaran. Batch 1–2 terverifikasi hijau via
  test DB-nya, tetapi integrator lanjutan wajib mengaudit pola serupa
  sebelum mengandalkan `update!` di modul baru (builder membandingkan
  terhadap nilai struct saat ini).
- **Env production**: key Midtrans kosong di `.env` lokal (mode mock);
  kredensial nyata + `MIDTRANS_IS_SANDBOX=false` wajib di luar
  pengembangan. Variabel AI relay (`AI_*_BASE_URL/API_KEY`,
  `AI_SERVICE_TIMEOUT_MS`, dll. dari CATATAN ai) belum ditambahkan ke
  `.env` — di luar daftar tugas integrasi ini; tool tanpa base URL
  membalas 503 jujur (paritas lama).
- Scaffold `src/models/user.rs` masih ada dan tidak dipakai guard
  (sisa batch 1, belum dibersihkan).

## Terblokir

- Tidak ada blocker integrasi. Sisa di atas adalah pekerjaan lanjutan/
  keputusan koordinator (guard peran, feature test HTTP penuh, halaman
  Inertia, konversi Mongo, event pencarian), bukan kegagalan verifikasi.
