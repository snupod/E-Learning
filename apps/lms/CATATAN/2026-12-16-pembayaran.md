# Catatan — Modul pembayaran (16 Des 2026)

Status: kode selesai di batas sentuh agen ini; **menunggu integrasi**
(DAFTAR, TUGAS, registrasi rute grup api, pendaftaran adaptor
`PemenuhOrderAi`, migrasi belum dijalankan sesuai instruksi). Belum
`Selesai`: belum ada HTTP feature test dan migrasi belum terbukti di
MariaDB.

## Yang dikerjakan

1. **Migrasi baru** `database/migrations/2026_12_16_170001..170005` (satu
   tabel per berkas, urutan FK benar): payments, earnings_ledger,
   invoices, payouts, ai_orders. Enum = kolom ENUM MariaDB + konstanta
   domain (pola katalog). FK ke pemilik pengguna memakai
   `foreign_id(...).references("users")` restrict; `courses` pada
   payments restrict (catatan keuangan tidak ikut terhapus saat kursus
   dihapus); `earnings_ledger.transaction_id` FK ke payments cascade +
   unique; `payouts.processed_by` nullable null_on_delete.
   `invoices.email_retry_at` tanpa default DB — actions terbitkan
   selalu mengisi epoch (paritas default lama di level aplikasi).
2. **Models** di `src/modules/pembayaran/models/` (satu berkas per
   model): Payment (+policy pemilik/admin), EarningsLedger (tabel
   `earnings_ledger` via override — nama jamak bawaan akan salah),
   Invoice (+policy), Payout (+policy admin), AiOrder (+policy).
   Tanpa `belongs_to` lintas modul; kolom id biasa, query eksplisit di
   actions. Factory tidak dibuat (FK induk lintas modul wajib diisi
   pemanggil — pola sama seperti belajar).
3. **Domain murni** di `src/modules/pembayaran/domain/`:
   `hash.rs` (SHA-256 untuk nomor invoice + SHA-512 tanda tangan +
   verifikasi konstanta-waktu, vektor FIPS 180-4 di unit test),
   `status.rs` (StatusBayar/StatusPayout/JenisProdukAi, peta status
   gateway, transisi sah, fee/net, pencocokan nominal sen, kedaluwarsa
   paksa, klaim lease, kandidat rekonsiliasi), `checkout.rs` (gerbang
   checkout kursus, format kupon, order id paritas, validasi checkout
   AI + durasi), `invoice.rs` (nomor deterministik, rupiah, klaim
   email, penulis PDF 1.4 minimal), `payout.rs` (validasi buat/tolak,
   boleh diproses, CSV). Hanya std + jiff + kernel.
4. **Actions** `src/modules/pembayaran/actions.rs`: buat checkout
   kursus (Snap/mock, settlement langsung harga nol), daftar saya/
   admin (pengayaan invoice/judul/pembeli batched), ekspor CSV
   pendapatan, webhook (+dispatch `ai-`), dev-settle, sinkron
   order/kursus, rekonsiliasi pending, fulfillment settlement
   (lease 120 dtk → enroll purchased belajar + kupon `markUsed`
   katalog + ledger fee env default 10% + invoice), invoice
   (terbit idempoten, klaim email lease 5 mnt, kirim email + PDF,
   pindai tertunda), PDF bytes, payout admin (buat langsung paid /
   daftar / ekspor CSV / pay / reject + email + audit pengaturan),
   dan API publik AI persis kontrak: `mulai_checkout_ai` +
   `selesaikan_order_ai_manual`.
5. **Handlers** resource-oriented di `handlers/` (payments, invoices,
   payouts) + `routes.rs` lokal **belum terdaftar** ke grup api.
   CSV sebagai respons teks (`Response`); PDF sebagai respons
   `application/pdf`. Webhook publik (`#[validate(anyone)]`),
   guard peran di handler/actions (`pelaku` membaca `Role` asli).
6. **Tests** `tests/pembayaran/` (main.rs + satu berkas per proses
   usulan): 39 test domain lulus (alur/sukses/gagal/peringatan per
   proses; tidak ada test performa — status `Berjalan`).
7. **Integrasi kontrak AI sudah terhubung** (bukan stub): trait
   kernel `PemenuhOrderAi` (`src/kernel/kontrak/pemenuh_order_ai.rs`)
   muncul dari agen ai paralel saat pengerjaan, dan
   `penuhi_order_ai` di actions kini me-resolve `dyn PemenuhOrderAi`
   lalu memanggil `penuhi(PemenuhanAi{...})` dengan
   `durasi_hari` = product_amount untuk subscription, 0 untuk topup.
   Bila singleton belum terdaftar, resolve gagal → galat sistem,
   lease dilepas, fulfillment tetap pending dan dapat dicoba ulang.

## Verifikasi (di `apps/lms`)

- `cargo test --test pembayaran`: **39 passed** (termasuk vektor
  SHA-512 FIPS; satu konstanta K sempat tertukar dua digit dan
  diperbaiki setelah perbandingan dengan akar kubik bilangan prima
  via python).
- `cargo test --test batas_framework`: 3 passed.
- `cargo fmt --check`: hijau.
- `cargo check --all-targets`: **exit 0** (run penuh hijau).
- `cargo clippy --all-targets -- -D warnings`: **exit 0, nol galat
  run penuh** pada verifikasi akhir sesi ini.
- `cargo test --test batas_modul`: 10 passed, 2 failed, keduanya
  bukan pelanggaran kode pembayaran: (a) `earnings_ledger` belum
  masuk DAFTAR (butir A, tugas integrator); (b) self-import
  modul `ai` mengimpor `ai` milik agen ai paralel. Tabel-tabel
  `ai_*` agen paralel juga belum terdaftar di DAFTAR (miliknya).
- Migrasi **tidak dijalankan** sesuai instruksi — skema belum
  terbukti di MariaDB. Integrator wajib `laravel migrate` + smoke
  test sebelum Selesai.

## Keputusan + deviasi dari perilaku lama

- **Enum = string + konstanta domain** (pola katalog): kolom ENUM,
  field model `String`, nilai tunggal hidup di domain.
- **Kunci JSON API snake_case** (bukan camelCase lama) — mengikuti
  seluruh modul batch 1–2. Nama rute/path tetap kontrak lama.
- **PDF minimal buatan sendiri** (deviasi yang diminta tugas):
  PDF 1.4 tidak terkompresi, satu halaman, Helvetica bawaan, teks
  baris demi baris (nomor, order, tanggal ISO UTC, metode, pembeli,
  item, harga sebelum diskon, diskon bila ada, total, catatan).
  Karakter non-ASCII menjadi `?`; label tanggal memakai ISO-8601 UTC
  (lama: locale id-ID Asia/Jakarta) — perbedaan tampilan kecil,
  isi data sama. Logo/warna pdfkit lama tidak ditiru. Unit test
  memeriksa awalan `%PDF-1.4`, isi nomor/total, dan offset xref.
- **Mode mock**: gateway dianggap tidak terkonfigurasi bila
  `MIDTRANS_SERVER_KEY` kosong atau `PAYMENTS_MOCK=true` (paritas
  `gatewayConfigured` lama; mock hanya di luar production).
  Dev-settle (kursus dan AI) menolak bila gateway terkonfigurasi
  atau `APP_ENV=production` (paritas pesan lama). Tanpa gateway,
  checkout kursus tetap pending (snap kosong) dan bisa dilunasi
  lewat dev-settle; checkout AI sama.
- **Signature**: SHA-512 murni std di domain, format
  `order_id+status_code+gross_amount+server_key` (teks gross apa
  adanya dari gateway), hex didekode case-insensitive, banding
  konstanta-waktu atas 64 byte. Nominal diverifikasi dalam sen
  (digit + 1–2 desimal; `"10000.50"` = 10000, `"10000.5"` ≠).
- **Transisi & fulfillment**: peta status dan `boleh_transisi`
  persis lama (refund terminal; settlement hanya ke refund).
  Klaim lease baca-then-tulis (pola belajar, ditandai `ponytail:`
  di klaim email; pola sama di fulfillment) — dua pemanggil serentak
  berpeluang sama-sama mengklaim; ledger unique + cek terdaftar +
  invoice idempoten menahan efek gandanya. Galat lease sibuk
  memakai kategori `KunciSibuk` (lama 503).
- **Email invoice**: terbit memicu satu usaha kirim di latar
  belakang (`laravel::task::spawn`); sisanya antrean persisten
  (klaim lease 5 mnt, gagal → retry +60 dtk) yang dipindai job
  terjadwal integrator (butir 5 di bawah). Email payout
  best-effort: kegagalan kirim ditelan agar baris payout + audit
  tetap tersimpan (lama: mailer gagal menggagalkan respons setelah
  baris tersimpan, audit terlewat — diperlakukan sebagai perbaikan,
  bukan paritas).
- **Ekspor CSV pendapatan dibatasi 5000 baris** (lama mengalir
  tanpa batas); AGENTS.md mewajibkan limit pada daftar. Header/
  urutan/kolom sama; BOM ditambah handler (pola ekspor identitas).
- **Ledger `platform_fee_percent` double** (lama Number): persen
  pecahan dari env tetap bisa disimpan; fee dibulatkan setengah ke
  atas seperti `Math.round` lama untuk nilai positif.
- **Payout tanpa validasi saldo ledger** dipertahankan (paritas):
  nominal hanya divalidasi ≥ Rp1.000 dan info bank 5..200.
  Pembayaran ke mentor selain peran `mentor` persis ditolak
  "Mentor tidak ditemukan" (paritas lama).
- **`mulai_checkout_ai`**: order_id dipasok pemanggil wajib
  berawalan `ai-` (titik dispatch webhook); order_id duplikat →
  `Konflik` (lama: gagal unique mentah). Snap AI tanpa expiry
  (paritas param lama), callback `{AI_APP_URL}/billing/finish`.
  Invoice AI memakai `product_label` tersimpan, jatuh ke
  `product_id` (lama menengok katalog produk live — di modul AI
  label sudah snapshot saat checkout, setara).
- **Read-model**: `daftar_pembayaran_saya/admin`, `sync-*`,
  `dev-settle` mengembalikan pengayaan batched (nomor invoice,
  judul kursus, pembeli) dalam satu query per jenis — tanpa N+1.

## Kebutuhan integrasi (untuk agen integrator — di luar batas sentuh saya)

### A. `src/modul.rs` — DAFTAR pembayaran

Tambah `"earnings_ledger"` ke `tabel` pembayaran (saat ini
`["ai_orders", "invoices", "payments", "payouts"]` — tanpa itu
`batas_modul` gagal untuk migrasi 170002) dan daftarkan proses:

```rust
proses: &[
    Proses { id: "pembayaran_checkout", nama: "Checkout pembayaran kursus: kupon, Snap/mock, settlement harga nol" },
    Proses { id: "pembayaran_webhook", nama: "Webhook gateway: tanda tangan SHA-512, mapping & transisi status, dispatch ai-" },
    Proses { id: "pembayaran_fulfillment", nama: "Fulfillment settlement: lease, enroll purchased, kupon, ledger, invoice" },
    Proses { id: "pembayaran_invoice", nama: "Invoice: nomor deterministik, PDF minimal, antrean email" },
    Proses { id: "pembayaran_payout", nama: "Payout admin: catat paid, daftar, ekspor, bayar/tolak + audit + email" },
    Proses { id: "pembayaran_rekonsiliasi", nama: "Rekonsiliasi: sinkron ke gateway, expire paksa, pindai pending" },
    Proses { id: "pembayaran_checkout_ai", nama: "Checkout AI: mulai_checkout_ai, dev-settle, fulfillment kontrak" },
],
```

Id di atas sama persis dengan nama test di `tests/pembayaran/` dan
nama berkasnya. Test performa belum dibuat (status `Berjalan`).

### B. `TUGAS.md`

Baris "Modul pembayaran" → `Berjalan` sekarang, `Selesai` setelah
migrasi dijalankan + integrasi beres. Tambah 7 baris proses di atas
dengan ✓ pada kategori yang testnya ada (alur/sukses/gagal/
peringatan), performa `-`.

### C. Registrasi rute + hookup adaptor AI

1. Daftarkan `crate::modules::pembayaran::routes::routes` ke grup
   **api** di `src/routes/api.rs` (prefix `/api` mengikuti kontrak
   lama; grup api bersesi batch 2 berlaku juga). Webhook publik
   ikut grup itu (paritas sesi + tanpa CSRF seperti modul lain).
2. Daftarkan implementasi adaptor `dyn PemenuhOrderAi`
   (`#[singleton(as = dyn PemenuhOrderAi)]` di `src/app.rs` atau
   adaptor modul ai, pola `PengirimSosial`) — tanpa ini
   fulfillment AI selalu galat sistem dan invoice AI tertunda
   (aman, dapat dicoba ulang). Kontraknya sudah dipanggil
   pembayaran lewat `laravel::resolve::<dyn PemenuhOrderAi>()`.
3. Guard peran mentor/admin halus: handler/actions sudah membaca
   `Role` asli (`pelaku`); rute admin tetap wajib dibuktikan via
   smoke test seperti batch 2.
4. Panggil `mulai_checkout_ai` / `selesaikan_order_ai_manual`
   dari modul AI persis tanda tangan publik di actions; order_id
   yang dipasok wajib berawalan `ai-`.

### D. Jadwal berkala (job/scheduler integrator)

Daftarkan dua tugas terjadwal tipis (`src/console/mod.rs` atau
job) yang memanggil actions yang sudah ada:

- tiap 60 detik: `pembayaran::actions::kirim_email_invoice_tertunda(20)`
  (paritas pindai email invoice lama: 20 baris per putaran).
- tiap 60 detik (jeda awal 15 dtk paritas lama): 
  `pembayaran::actions::rekonsiliasi_pending(50)`.
Keduanya idempoten di level actions; scheduler hanya memicu.

### E. Env yang dibutuhkan (tambah ke `.env` lokal saat integrasi)

```
MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=
MIDTRANS_IS_SANDBOX=true
PAYMENTS_MOCK=false
PAYMENTS_EXPIRY_HOURS=24
PLATFORM_FEE_PERCENT=10
PAYMENTS_APP_URL=
AI_APP_URL=
```
Semua opsional: tanpa server key berlaku mode mock (checkout
pending + dev-settle). `MIDTRANS_CLIENT_KEY` dibaca konfigurasi
lama tetapi tidak dipakai panggilan Snap (auth memakai server key;
paritas perilaku klien lama). `PAYMENTS_APP_URL` jatuh ke
`APP_URL` lalu `http://localhost:5173`; `AI_APP_URL` bawaan
`http://localhost:5174`.

### F. `PERUBAHAN` paritas skema (`tests/paritas_skema.rs`, integrator mengisi)

```rust
// Pembayaran: collection Mongo transactions/earnings_ledger/payment_invoices/payout_requests/ai_orders -> tabel relasional.
("payments", "userId:teks", "user_id:integer"),
("payments", "courseId:teks", "course_id:integer"),
("payments", "mentorId:teks", "mentor_id:integer"),
("payments", "orderId:teks", "order_id:teks"),
("payments", "grossAmount:integer", "gross_amount:integer"),
("payments", "couponCode:teks", "coupon_code:teks"),
("payments", "discountAmount:integer", "discount_amount:integer"),
("payments", "status:teks", "status:enum"),
("payments", "snapToken:teks", "snap_token:teks"),
("payments", "redirectUrl:teks", "redirect_url:teks"),
("payments", "paymentType:teks", "payment_type:teks"),
("payments", "webhookPayload:teks_panjang", "webhook_payload:lain"),
("payments", "settledAt:timestamp", "settled_at:timestamp"),
("payments", "fulfillmentPending:boolean", "fulfillment_pending:boolean"),
("payments", "fulfillmentLease:teks", "fulfillment_lease:teks"),
("payments", "fulfillmentLeaseUntil:timestamp", "fulfillment_lease_until:timestamp"),
("payments", "lastSyncedAt:timestamp", "last_synced_at:timestamp"),
("earnings_ledger", "-", "id:integer"),
("earnings_ledger", "transactionId:teks", "transaction_id:integer"),
("earnings_ledger", "mentorId:teks", "mentor_id:integer"),
("earnings_ledger", "gross:integer", "gross:integer"),
("earnings_ledger", "platformFeePercent:integer", "platform_fee_percent:integer"),
("earnings_ledger", "net:integer", "net:integer"),
("earnings_ledger", "settledAt:timestamp", "settled_at:timestamp"),
("invoices", "orderId:teks", "order_id:teks"),
("invoices", "number:teks", "number:teks"),
("invoices", "userId:teks", "user_id:integer"),
("invoices", "buyerName:teks", "buyer_name:teks"),
("invoices", "buyerEmail:teks", "buyer_email:teks"),
("invoices", "itemTitle:teks", "item_title:teks"),
("invoices", "amount:integer", "amount:integer"),
("invoices", "discountAmount:integer", "discount_amount:integer"),
("invoices", "paymentType:teks", "payment_type:teks"),
("invoices", "paidAt:timestamp", "paid_at:timestamp"),
("invoices", "mock:boolean", "mock:boolean"),
("invoices", "emailedAt:timestamp", "emailed_at:timestamp"),
("invoices", "emailRetryAt:timestamp", "email_retry_at:timestamp"),
("invoices", "emailLease:teks", "email_lease:teks"),
("payouts", "mentorId:teks", "mentor_id:integer"),
("payouts", "amount:integer", "amount:integer"),
("payouts", "status:teks", "status:enum"),
("payouts", "bankInfo:teks", "bank_info:teks"),
("payouts", "adminNote:teks", "admin_note:teks"),
("payouts", "processedBy:teks", "processed_by:integer"),
("payouts", "processedAt:timestamp", "processed_at:timestamp"),
("ai_orders", "userId:teks", "user_id:integer"),
("ai_orders", "productId:teks", "product_id:teks"),
("ai_orders", "productLabel:teks", "product_label:teks"),
("ai_orders", "productKind:teks", "product_kind:enum"),
("ai_orders", "productAmount:integer", "product_amount:integer"),
("ai_orders", "orderId:teks", "order_id:teks"),
("ai_orders", "grossAmount:integer", "gross_amount:integer"),
("ai_orders", "status:teks", "status:enum"),
("ai_orders", "snapToken:teks", "snap_token:teks"),
("ai_orders", "redirectUrl:teks", "redirect_url:teks"),
("ai_orders", "paymentType:teks", "payment_type:teks"),
("ai_orders", "webhookPayload:teks_panjang", "webhook_payload:lain"),
("ai_orders", "settledAt:timestamp", "settled_at:timestamp"),
("ai_orders", "fulfillmentPending:boolean", "fulfillment_pending:boolean"),
("ai_orders", "fulfillmentLease:teks", "fulfillment_lease:teks"),
("ai_orders", "fulfillmentLeaseUntil:timestamp", "fulfillment_lease_until:timestamp"),
```

Perbedaan non-kolom (catat sebagai komentar di atas `PERUBAHAN`):
- Nama tabel: `transactions` → `payments`, `payment_invoices` →
  `invoices`, `payout_requests` → `payouts` (sesuai DAFTAR modul).
- `invoices.email_retry_at` tanpa default DB; epoch diisi actions
  saat terbit (perilaku sama).
- PDF buatan sendiri (Helvetica, tanpa logo/kompresi); tanggal
  pada PDF ISO UTC, bukan locale id-ID.
- Kunci JSON API snake_case; email payout best-effort (lihat
  Keputusan); ekspor pendapatan dibatasi 5000 baris.
- `earnings_ledger` tidak ada di DAFTAR saat ini — entri tabel di
  atas mengasumsikan butir A dikerjakan integrator.

### G. Migrasi

Jalankan `laravel migrate` (170001..170005) di MariaDB. Belum
dibuktikan: urutan FK lintas modul (users/courses/payments sudah
ada dari batch 1–2; earnings FK ke payments dalam batch ini),
kolom `double` platform_fee_percent, JSON webhook_payload, dan
ENUM status.

## Terblokir

- `batas_modul` run penuh menunggu DAFTAR butir A (tabel
  `earnings_ledger`) — tugas integrator. Pemeriksaan arah impor
  dan token tabel pada kode pembayaran bersih (kegagalan tersisa
  di test yang sama hanya DAFTAR tersebut dan self-import modul
  `ai` milik agen paralel).
- Tidak ada blocker kontraktual: `PemenuhOrderAi` sudah terhubung
  nyata; tinggal pendaftaran singleton adaptor oleh integrator.

## Lanjutan

- Integrator: DAFTAR (A), TUGAS (B), rute + adaptor AI + jadwal
  (C–D), env (E), PERUBAHAN (F), lalu `laravel migrate` + smoke
  HTTP (checkout mock → dev-settle → enroll/ledger/invoice,
  webhook bertanda tangan benar/salah, payout admin, PDF).
- HTTP feature test per modul (checkout/webhook/payout) belum ada;
  test saat ini domain murni.
- Factory model pembayaran menunggu pola parent lintas modul.
