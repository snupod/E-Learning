# 📋 Daftar Optimasi Menyeluruh LMS
> Eksekusi 25 Nov 2026: status dan bukti rinci di [OPTIMASI-LMS-HASIL.md](OPTIMASI-LMS-HASIL.md). Nomor 10 dilewati. Checkbox tercentang mencakup implementasi yang sudah tersedia; batas verifikasi lokal/produksi dijelaskan dalam laporan.

> Catatan pribadi — hasil audit & pembahasan (Nov 2025).
> Baseline saat ini: build hijau, 64 tes API + 55 tes UI lulus, observability Grafana aktif, CI belum ada.

---

## Legenda prioritas

- 🔴 **Sekarang** — dampak besar / risiko bila dibiarkan
- 🟡 **Segera** — nilai tinggi, tidak mendesak
- 🟢 **Nanti** — saat LMS tumbuh besar

---

## 1. 🔍 Elasticsearch & Pencarian

### Tier 1 — Pembersihan & dasar (±15 menit)
- [x] Hapus ±90 kursus sampah uji di Mongo (judul `Kursus * Uji/UI` buatan test; **jangan sentuh "asdasdasd"**)
- [x] Reindex ES dari Mongo (`POST /api/admin/search/reindex`) → index ramping (~6 docs)
- [x] Set `number_of_replicas: 0` (node tunggal) → status cluster kuning → **hijau**
- [x] Tentukan `index.refresh_interval` sadar: 1s (pencarian realtime) / 30s (hemat bulk)

### Tier 2 — Kualitas pencarian (±1-2 jam)
- [x] **Hubungkan katalog frontend → `GET /search/courses`** (ganti Mongo `$regex` — endpoint sudah siap + teruji)
- [x] Mapping eksplisit: `title`=text, `status`/`categoryId`=keyword, `studentsCount`=integer
- [x] Analyzer bahasa Indonesia (stemming: "mengajar" ↔ "pelatihan")
- [x] Highlighting — kata kunci disorot di hasil
- [x] Agregasi facet — chip filter bertjumlah: "Medis (12) · Gratis (5)"

### Tier 3 — Ketangguhan
- [x] Koneksi ES via klien resmi `@elastic/elasticsearch` (ganti `fetch` mentah) → retry/timeout bawaan + span OTel `elasticsearch.*`
- [x] Index **alias** `lms-courses` → reindex zero-downtime
- [x] **Snapshot otomatis ES ke MinIO** (dua layanan sendiri saling menopang)

### Tier 4 — Saat membesar
- [ ] Autocomplete (completion suggester)
- [ ] "Kursus serupa" (more_like_this) di halaman detail
- [ ] Index artikel + diskusi (pencarian konten)
- [ ] Multi-node + shard tuning (jutaan dokumen)

---

## 2. 🖥️ Frontend (React + Vite)

- [x] 🔴 **Code splitting** — bundle JS sekarang **1,3 MB** (satu chunk!):
  - Lazy routes (`React.lazy` per halaman: Admin, Mentor, Learn — yang jarang diakses awal)
  - Target: chunk awal < 500 KB
- [x] 🟡 Prefetch data katalog saat hover link (react-query `prefetchQuery`)
- [x] 🟡 Thumbnail responsif + `loading="lazy"` (varian ukuran dari MinIO)
- [ ] 🟢 Virtualisasi daftar panjang (peserta, transaksi) saat data > ratusan
- [ ] 🟢 PWA/offline ringan (service worker) untuk lembar belajar

---

## 3. ⚙️ Backend (NestJS)

- [x] 🔴 **Caching dengan Redis** — Redis sudah jalan di mesin (port 6379) tapi belum dipakai:
  - Katalog + kategori (TTL 1-5 menit) → hemat query Mongo
  - Rate limiting backend Redis-based (sekarang in-memory → hilang saat restart & tak_shared antar instance)
- [x] 🟡 Audit tabel MongoDB: pastikan index pada field panas (`slug` unique, `email` unique, `courseId`, `studentId`, `orderId` unique)
- [x] 🟡 Bersihkan koleksi buntu: refresh session & OTP kedaluwarsa (TTL index Mongo otomatis hapus)
- [x] 🟢 Compression (gzip/brotli) di level server/proxy
- [x] 🟢 Cek N+1 query di endpoint list (enrollments + courses join)

---

## 3b. 💾 Coding Hemat Resource (kode yang ramah infrastruktur)

> Prinsip: kode ditulis agar infrastruktur kecil pun cukup — hemat RAM/CPU/disk/bandwidth.

### 💾 RAM — jangan pegang lebih dari perlu
- [x] 🔴 **`.lean()` di semua query baca** (Mongoose Document → objek polos, 5-10× lebih hemat RAM) — gelombang 2: learning, enrollments, courses+curriculum, users (findById lean — virtual `id` diganti `_id`), ratings, discussions, assignments, mentor-insights, coupons, articles, announcements, notes, pages, audit, ai-billing/ai-workspace list; dokumen yang di-mutasi (`.save()`) tetap hydrated
- [x] 🔴 **Projection**: endpoint list hanya `.select()` field yang ditampilkan (bukan seluruh dokumen) — termasuk `transactions` tanpa `webhookPayload`
- [x] 🔴 **Pool Mongo kecil**: `maxPoolSize: 15` (default 100 koneksi = rakus RAM)
- [x] 🔴 **Batas memori Node**: `NODE_OPTIONS=--max-old-space-size=512` di compose produksi
- [x] Streaming file (PDF/unduhan) — di-pipe, jangan di-buffer penuh di RAM: unduhan invoice PDF via `renderInvoicePdfStream` (PDFDocument = Readable → `StreamableFile`); sertifikat dilayani presigned MinIO; CSV mentor sudah streaming

### ⏱️ CPU & ketahanan — jangan ada yang menggantung
- [x] 🔴 **Timeout semua call keluar**: fetch ES (`search.service`) & Midtrans → `AbortSignal.timeout(5000)`
- [x] 🟡 Circuit breaker ringan: ES gagal 3× → skip 30 detik (web tetap jalan via Mongo)
- [x] 🟡 Kerja berat (PDF besar/ekspor) masuk antrean seperti email — render sertifikat (termasuk unduh gambar template) lewat antrean persisten Mongo (lease + retry + pindai macet saat boot); UI menampilkan "sedang diproses" lalu auto-refetch
- [x] 🟡 Thumbnail varian kecil dibuat SEKALI saat upload (`sharp`) — bukan tiap request

### 📉 Bandwidth
- [x] 🔴 **Code splitting** (bundle 1,3 MB → <500 KB) — kuota pengunjung + render cepat
- [x] 🟡 Kompresi gzip/brotli di proxy (JSON menyusut 70-90%)
- [x] 🟡 Cache header aset: `Cache-Control: max-age=31536000, immutable` untuk `/assets/*`
- [x] 🟡 DTO whitelist — kirim field yang ditampilkan saja

### 💽 Disk
- [x] 🟡 Log produksi level `warn` + rotasi
- [x] 🟡 TTL index Mongo untuk data sementara (OTP, refresh session)
- [ ] ✅ Bersihkan kursus uji (tercatat di bagian ES)

### 🔋 Sampling produksi
- [x] 🟢 OTel traces: 100% di dev → **10-20% di produksi** (hemat resource + kuota)

### Aturan anti-duplikasi telemetri
- [x] Frontend = Faro saja (jangan OTel JS)
- [x] Backend = OTel saja; bila tambah Sentry → via `@sentry/opentelemetry` (span processor)
- [x] Span "dobel" frontend+backend untuk request sama = distributed tracing (benar, bukan duplikasi)

---

## 4. 💰 Transaksi & Pembayaran

- [ ] ✅ Idempotensi webhook — sudah ada (nomor invoice tetap, anti dobel-proses) — **pertahankan**
- [x] 🟡 Job rekonsiliasi harian: bandingkan status order vs Midtrans (deteksi order menggantung > 24 jam)
- [x] 🟡 Payout: batas minimum + schedule otomatis — **putusan final: skip** (catatan transfer manual sudah cukup; automasi baru layak saat mentor puluhan+ — butuh provider disbursement berbayar + KYB; struktur data `PayoutRequest` pending/paid/rejected sudah siap bila nanti dilanjutkan). Batas pencatatan Rp1.000 sudah ada.
- [ ] 🟢 Laporan pendapatan mentor (CSV/PDF) + slip pajak

---

## 5. 📧 Email

- [ ] ✅ Antrean persisten + retry — sudah ada — pertahankan
- [x] 🟡 Template email yang responsif (sekarang HTML sederhana) + preview di Mailpit
- [ ] 🟢 Email digest mingguan (progres belajar siswa)

---

## 6. 🚀 Infrastruktur & Deployment

- [x] 🟢 Backup otomatis: mongodump + snapshot ES → ke MinIO/ruang lain, uji restore berkala
- [ ] 🟢 HTTPS + domain produksi + HSTS

---

## 7. 🔐 Keamanan

- [ ] ✅ Privacy headers + sanitasi HTML + rate limit + audit log — sudah ada — pertahankan
- [ ] 🟡 Rotasi token: token GitLab `glpat-...` (berlaku s.d. 11 Des) — cabat/rotasi setelah tidak dipakai — **ditunda oleh pemilik (26 Nov)**; ingatkan sendiri sebelum tenggat
- [ ] 🟡 2FA untuk akun admin (opsional tapi disarankan) — **ditunda oleh pemilik (26 Nov)**
- [ ] 🟢 Kredensial produksi terpisah total dari `.env` dev (secret manager / env di deploy)
- [ ] 🟢 Security header tambahan: CSP ketat, HSTS di produksi

---

## 8. 🧪 Test & Kualitas

- [ ] ✅ Sistem test Playwright: API 64 kasus + UI 55 kasus — hijau, idempoten
- [x] 🟡 Gelombang 2: perluas cakupan modul tipis (announcements, discussions, notifications detail)
- [ ] 🟢 Coverage report + target minimal (mis. 60% service layer)
- [x] 🟢 Uji beban ringan (autocannon/k6) untuk endpoint panas

---

## 9. 📊 Observability

- [ ] ✅ OTel backend (traces/metrics/logs) + Faro frontend → Grafana Cloud — hidup
- [ ] 🟡 Dashboard tetap: APM `lms-api` + Frontend `lms-web` (simpan sebagai dashboard tetap) — **script impor siap**: `GRAFANA_URL=… GRAFANA_TOKEN=… node scripts/import-grafana.mjs` (folder `lms`, bind datasource Prometheus/Loki, alert rules, contact point `--apply-policies`; butuh token Admin akun Grafana)
- [ ] 🟡 Alert: error rate > x%, latency p95 > y, disk penuh → notifikasi (email/Telegram) — diimpor oleh script yang sama dengan `ALERT_EMAIL=` (opsional `ALERT_TELEGRAM_CHAT_ID` + `TELEGRAM_BOT_TOKEN`)
- [ ] 🟢 Migrasi ke Grafana self-hosted di Dell (cukup ganti `OTEL_EXPORTER_OTLP_ENDPOINT` + `VITE_FARO_URL`)
- [x] 🟢 Event bisnis kustom: `enroll_berhasil`, `kuis_selesai`, `pembayaran_sukses` → grafik konversi

---

## 10. 💡 Produk (opsi pertumbuhan)

- [x] 🟢 Halaman akun `/akun/*` — **putusan final: tetap modal** (`AccountDialog` + `ProfileForms`, section: profil, keamanan, nilai, ulasan, pesanan; sudah lazy-chunk). Rute placeholder sudah dihapus; halaman sungguhan tidak diperlukan (akun jarang diakses, tidak butuh SEO/deep-link)
- [ ] 🟢 Sertifikat: verifikasi QR code di PDF
- [ ] 🟢 Notifikasi email pengingat belajar harian
- [ ] 🟢 Kelas live + integrasi LiveKit (script livekit_check pernah ada)

---

## Urutan eksekusi yang disarankan (sprint kecil)

| Sprint | Isi | Estimasi |
|---|---|---|
| 1 | ES Tier 1 (bersih+reindex+hijau) + coding hemat resource (timeout, .lean(), pool) | ±1 hari |
| 2 | Katalog → ES + Redis caching + index Mongo audit | ±1 hari |
| 3 | Highlight/facet + dashboard Grafana tetap + alert | ±1 hari |
| 4 | Autocomplete + OpenReplay/PostHog (replay, kalau dimaukan) | ±1 hari |
| 5+ | Tier 4 sesuai pertumbuhan | menyusul |
