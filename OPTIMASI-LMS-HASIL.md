# Hasil pengerjaan optimasi LMS

Tanggal: 25 November 2026. Nomor 10 tidak dikerjakan. Daftar audit asal mencampur tugas sekarang, tugas bersyarat saat skala meningkat, dan aktivasi layanan eksternal; status di bawah membedakannya.

| Nomor | Hasil |
|---|---|
| 1 | Pencarian katalog memakai ES; fallback MongoDB, analyzer Indonesia, sinonim ajar/latih, highlight aman, facet, klien resmi, timeout, circuit breaker, alias dan bulk reindex bertahap tersedia. Data lokal: 9 kursus, 6 terbit, tidak ada kandidat judul uji. Cluster hijau. Snapshot MinIO otomatis dan restore ES teruji. |
| 2 | Semua halaman selain landing dipecah melalui lazy route; editor, dialog akun, notifikasi, dan asisten terpisah. Prefetch katalog pada hover/focus. Thumbnail 320/640/960 WebP dibuat sekali, dipakai melalui srcSet, lazy loading, dan dimensi eksplisit. |
| 3 | Redis aktif untuk cache katalog/kategori dan rate limit bersama dengan Lua atomik. Dua indeks MongoDB yang kurang telah ditambahkan; indeks unik dan TTL OTP/sesi terverifikasi. N+1 dikurangi pada katalog, enrollment, diskusi, payout, dan pendapatan mentor. |
| 3b | Pool MongoDB 15, lean/projection pada jalur baca utama, pembatasan antrean thumbnail, timeout ES/Midtrans/S3/Redis, pengiriman CSV melalui stream, heap produksi 512 MB, konfigurasi kompresi/cache aset/rotasi log, sampling trace produksi 15%. DTO publik pencarian tidak mengekspos deskripsi penuh atau storage key. |
| 4 | Idempotensi pembayaran dipertahankan; rekonsiliasi pending sudah ada setiap menit, termasuk pesanan lama, sehingga tidak ditambah job harian duplikat. Timeout gateway dan sanitasi error ditambahkan. Endpoint CSV pendapatan mentor tersedia di `/api/payments/mentor/earnings.csv`, dilindungi role dan hanya memakai identitas peminta. Batas pencatatan payout Rp1.000 sudah ada. |
| 5 | Wrapper email responsif terpusat ditambahkan. Antrean/retry yang sudah tersedia dipertahankan. |
| 6 | Backup MongoDB ke MinIO dan restore 36 koleksi teruji. Snapshot ES dan restore 6 dokumen teruji. Jadwal backup Windows harian 02:00 dan restore Minggu 03:00 terdaftar. Dockerfile, compose produksi dan Caddy HTTPS/HSTS/CSP/kompresi disiapkan; Caddy tervalidasi. |
| 7 | Aturan privasi, sanitasi dan audit dipertahankan. Produksi memakai environment terpisah dan `.dockerignore` mengecualikan file rahasia. Error gateway disederhanakan agar detail autentikasi SDK tidak ikut log. Header tambahan tersedia di Caddy. |
| 8 | Tes API diperluas untuk pengumuman, diskusi, isolasi notifikasi, dan CSV. Tes unit mencakup fallback/circuit breaker, kegagalan rebuild, whitelist hasil, cache, throttling, email dan thumbnail. Launcher tes dibuat kompatibel Windows. Smoke load lokal lulus. |
| 9 | Metrik request/durasi HTTP dan event bisnis ditambahkan tanpa label user/course. Dashboard API/frontend dan aturan alert tersimpan sebagai artefak repository. OTel backend dan Faro frontend dipertahankan; shutdown OTel mengikuti lifecycle Nest. |

## Bukti verifikasi

- Build API dan web serta lint lulus. Chunk JS utama 375,43 KB (gzip 117,43 KB). Lint masih mencatat warning yang sudah ada.
- Regresi lengkap: **68 tes API dan 55 tes UI lulus** di database/indeks terpisah; fixture kemudian dibersihkan. Sembilan kursus LMS yang ada tetap utuh.
- Unit: **9 tes lulus**, termasuk respons timeout saat alias sebenarnya sudah terganti. Coverage scoped modul search, Redis dan template email: **88,05% line**, dengan target minimal 60% untuk scope tersebut. Ini bukan coverage seluruh service layer.
- Pemeriksaan browser tersendiri: 390px dan 1280px, tanpa overflow; highlight, facet, Enter, navigasi Back, serta pemulihan error lulus. Tombol unduh CSV mentor juga teruji pada kedua ukuran. Screenshot di `.tmp/ui-optimizations/`.
- Smoke load: 5 koneksi selama 10 detik, 10.526 respons sukses, nol kegagalan, p95 10 ms. Ini pengukuran localhost dengan data kecil, bukan kapasitas produksi.
- Indeks unik `slug`, `email`, `orderId`, indeks enrollment, dan TTL OTP/sesi terverifikasi. Indeks popularitas kursus dan pencarian submission siswa ditambahkan.
- Backup dan restore lokal sukses. Task backup harian telah dijalankan melalui Task Scheduler dengan `LastTaskResult: 0`. Snapshot memakai bucket `lms-backups`, prefix `elasticsearch/`; arsip MongoDB memakai prefix `mongo/`.

## Masih terbuka

Berikut belum boleh dianggap selesai hanya karena konfigurasi atau sebagian fondasinya tersedia:

- **1, tier 4:** autocomplete, kursus serupa, indeks artikel/diskusi, dan multi-node/shard tuning. Bagian ini dalam audit memang diberi syarat saat skala meningkat; belum diimplementasikan pada dataset lokal sembilan kursus.
- **2:** virtualisasi saat jumlah baris terender mencapai ratusan dan PWA/offline lembar belajar. Daftar utama sudah memiliki pagination; service worker untuk data privat belum ditambahkan.
- **3b:** audit `.lean()`/projection seluruh query baca belum menyeluruh. Getter dokumen yang dipakai mutasi tetap hydrated; perubahan sesi ini difokuskan pada jalur baca utama. Pemindahan seluruh ekspor/PDF berat ke antrean belum selesai; CSV mentor dibuat streaming.
- **4:** payout otomatis — **putusan pemilik: skip** (transfer manual dicatat via `PayoutRequest` sudah cukup pada skala ini; item ditutup di daftar audit). PDF laporan dan slip pajak memerlukan format serta data perpajakan yang sah — tetap terbuka. Tidak ada transfer atau dokumen pajak yang direkayasa.
- **5:** digest mingguan memerlukan pilihan berlangganan dan definisi isi; belum diaktifkan untuk pengguna.
- **6:** domain, secret manager, kredensial produksi, lokasi backup off-host, deployment image produksi dan uji integrasi pada domain produksi belum tersedia. Jadwal lokal memakai sesi Windows interaktif dan Docker Desktop aktif.
- **7:** rotasi/cabut token GitLab belum dilakukan karena target akun/token tidak teridentifikasi. Jangan menyalin token ke chat. 2FA admin bersifat opsional pada audit dan belum ditambahkan.
- **8:** coverage menyeluruh service layer dan target global 60% belum tersedia. Coverage yang dicatat hanya scope modul optimasi.
- **9:** dashboard belum diimpor ke akun Grafana; alert belum dihubungkan ke penerima email/Telegram. Selector Faro dan datasource harus disesuaikan dengan collector akun. Migrasi self-hosted belum dilakukan.

## Gelombang 2 (25 Nov 2026, sesi lanjutan)

| Item | Hasil |
|---|---|
| 3b `.lean()`/projection | Sweep menyeluruh di 20+ service: query baca di-lean (list + single detail), endpoint list pakai `.select()`/negasi (transaksi tanpa `webhookPayload`), 4 N+1 dibatch (ulasan, peserta mentor, daftar admin, sertifikat). Dokumen yang di-mutasi via `.save()` tetap hydrated; virtual `id` user diganti `_id` di konsumen terkait. |
| Streaming file | Unduhan invoice PDF tidak lagi di-buffer: `renderInvoicePdfStream` (PDFKit `PDFDocument` = Readable) → `StreamableFile`. Lampiran email tetap pakai varian buffer. |
| Antrean kerja berat | Render sertifikat pindah ke antrean persisten Mongo (status `processing`→`ready`, lease 5 menit, retry ≤5×, pindai macet tiap 60 detik saat boot). `issue()` kembali instan; UI menampilkan status "Sedang diproses" dengan refetch otomatis. |
| Template email | Wrapper `renderMail` diuji nyata: terkirim via SMTP ke Mailpit, HTML memuat viewport/table-layout/footer peringatan, subjek di-escape. |
| Grafana | `scripts/import-grafana.mjs` siap (dashboard + folder `lms` + 3 alert rule + contact point email/Telegram + opsi `--dry-run`/`--apply-policies`); menunggu `GRAFANA_URL`/`GRAFANA_TOKEN` dari pemilik akun. |

Verifikasi: build API+web hijau, unit 9/9, regresi API **68/68 lulus**, e2e UI **55/55 lulus** (invoice PDF stream & antrean sertifikat teruji end-to-end). Catatan: ES sempat mati di mesin — health menunjukkan `elasticsearch.ok=false` dan katalog otomatis memakai fallback MongoDB (circuit breaker bekerja seperti dirancang). Kegagalan login e2e pada sesi ini bukan bug kode: dev API lama masih memegang port 3000 tanpa override `THROTTLE_LOGIN_LIMIT`, sehingga throttle login 5/menit terus tersaturasi; setelah proses basi dimatikan dan Playwright memakai test API-nya sendiri, seluruh suite hijau.

Panduan menjalankan, batas operasional backup, variabel produksi, dashboard dan alert: folder `infra/` kini dipecah per aplikasi — lihat [apps/api/infra/README.md](apps/api/infra/README.md) dan [apps/web/infra/README.md](apps/web/infra/README.md).
