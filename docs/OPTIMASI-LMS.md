# 📋 Daftar Optimasi Menyeluruh LMS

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
- [ ] Hapus ±90 kursus sampah uji di Mongo (judul `Kursus * Uji/UI` buatan test; **jangan sentuh "asdasdasd"**)
- [ ] Reindex ES dari Mongo (`POST /api/admin/search/reindex`) → index ramping (~6 docs)
- [ ] Set `number_of_replicas: 0` (node tunggal) → status cluster kuning → **hijau**
- [ ] Tentukan `index.refresh_interval` sadar: 1s (pencarian realtime) / 30s (hemat bulk)

### Tier 2 — Kualitas pencarian (±1-2 jam)
- [ ] **Hubungkan katalog frontend → `GET /search/courses`** (ganti Mongo `$regex` — endpoint sudah siap + teruji)
- [ ] Mapping eksplisit: `title`=text, `status`/`categoryId`=keyword, `studentsCount`=integer
- [ ] Analyzer bahasa Indonesia (stemming: "mengajar" ↔ "pelatihan")
- [ ] Highlighting — kata kunci disorot di hasil
- [ ] Agregasi facet — chip filter bertjumlah: "Medis (12) · Gratis (5)"

### Tier 3 — Ketangguhan
- [ ] Koneksi ES via klien resmi `@elastic/elasticsearch` (ganti `fetch` mentah) → retry/timeout bawaan + span OTel `elasticsearch.*`
- [ ] Index **alias** `lms-courses` → reindex zero-downtime
- [ ] **Snapshot otomatis ES ke MinIO** (dua layanan sendiri saling menopang)

### Tier 4 — Saat membesar
- [ ] Autocomplete (completion suggester)
- [ ] "Kursus serupa" (more_like_this) di halaman detail
- [ ] Index artikel + diskusi (pencarian konten)
- [ ] Multi-node + shard tuning (jutaan dokumen)

---

## 2. 🖥️ Frontend (React + Vite)

- [ ] 🔴 **Code splitting** — bundle JS sekarang **1,3 MB** (satu chunk!):
  - Lazy routes (`React.lazy` per halaman: Admin, Mentor, Learn — yang jarang diakses awal)
  - Target: chunk awal < 500 KB
- [ ] 🟡 Prefetch data katalog saat hover link (react-query `prefetchQuery`)
- [ ] 🟡 Thumbnail responsif + `loading="lazy"` (varian ukuran dari MinIO)
- [ ] 🟢 Virtualisasi daftar panjang (peserta, transaksi) saat data > ratusan
- [ ] 🟢 PWA/offline ringan (service worker) untuk lembar belajar

---

## 3. ⚙️ Backend (NestJS)

- [ ] 🔴 **Caching dengan Redis** — Redis sudah jalan di mesin (port 6379) tapi belum dipakai:
  - Katalog + kategori (TTL 1-5 menit) → hemat query Mongo
  - Rate limiting backend Redis-based (sekarang in-memory → hilang saat restart & tak_shared antar instance)
- [ ] 🟡 Audit tabel MongoDB: pastikan index pada field panas (`slug` unique, `email` unique, `courseId`, `studentId`, `orderId` unique)
- [ ] 🟡 Bersihkan koleksi buntu: refresh session & OTP kedaluwarsa (TTL index Mongo otomatis hapus)
- [ ] 🟢 Compression (gzip/brotli) di level server/proxy
- [ ] 🟢 Cek N+1 query di endpoint list (enrollments + courses join)

---

## 3b. 💾 Coding Hemat Resource (kode yang ramah infrastruktur)

> Prinsip: kode ditulis agar infrastruktur kecil pun cukup — hemat RAM/CPU/disk/bandwidth.

### 💾 RAM — jangan pegang lebih dari perlu
- [ ] 🔴 **`.lean()` di semua query baca** (Mongoose Document → objek polos, 5-10× lebih hemat RAM)
- [ ] 🔴 **Projection**: endpoint list hanya `.select()` field yang ditampilkan (bukan seluruh dokumen)
- [ ] 🔴 **Pool Mongo kecil**: `maxPoolSize: 15` (default 100 koneksi = rakus RAM)
- [ ] 🔴 **Batas memori Node**: `NODE_OPTIONS=--max-old-space-size=512` di compose produksi
- [ ] Streaming file (PDF/unduhan) — di-pipe, jangan di-buffer penuh di RAM

### ⏱️ CPU & ketahanan — jangan ada yang menggantung
- [ ] 🔴 **Timeout semua call keluar**: fetch ES (`search.service`) & Midtrans → `AbortSignal.timeout(5000)`
- [ ] 🟡 Circuit breaker ringan: ES gagal 3× → skip 30 detik (web tetap jalan via Mongo)
- [ ] 🟡 Kerja berat (PDF besar/ekspor) masuk antrean seperti email
- [ ] 🟡 Thumbnail varian kecil dibuat SEKALI saat upload (`sharp`) — bukan tiap request

### 📉 Bandwidth
- [ ] 🔴 **Code splitting** (bundle 1,3 MB → <500 KB) — kuota pengunjung + render cepat
- [ ] 🟡 Kompresi gzip/brotli di proxy (JSON menyusut 70-90%)
- [ ] 🟡 Cache header aset: `Cache-Control: max-age=31536000, immutable` untuk `/assets/*`
- [ ] 🟡 DTO whitelist — kirim field yang ditampilkan saja

### 💽 Disk
- [ ] 🟡 Log produksi level `warn` + rotasi
- [ ] 🟡 TTL index Mongo untuk data sementara (OTP, refresh session)
- [ ] ✅ Bersihkan kursus uji (tercatat di bagian ES)

### 🔋 Sampling produksi
- [ ] 🟢 OTel traces: 100% di dev → **10-20% di produksi** (hemat resource + kuota)

### Aturan anti-duplikasi telemetri
- [ ] Frontend = Faro saja (jangan OTel JS)
- [ ] Backend = OTel saja; bila tambah Sentry → via `@sentry/opentelemetry` (span processor)
- [ ] Span "dobel" frontend+backend untuk request sama = distributed tracing (benar, bukan duplikasi)

---

## 4. 💰 Transaksi & Pembayaran

- [ ] ✅ Idempotensi webhook — sudah ada (nomor invoice tetap, anti dobel-proses) — **pertahankan**
- [ ] 🟡 Job rekonsiliasi harian: bandingkan status order vs Midtrans (deteksi order menggantung > 24 jam)
- [ ] 🟡 Payout: batas minimum + schedule otomatis
- [ ] 🟢 Laporan pendapatan mentor (CSV/PDF) + slip pajak

---

## 5. 📧 Email

- [ ] ✅ Antrean persisten + retry — sudah ada — pertahankan
- [ ] 🟡 Template email yang responsif (sekarang HTML sederhana) + preview di Mailpit
- [ ] 🟢 Email digest mingguan (progres belajar siswa)

---

## 6. 🚀 Infrastruktur & Deployment

- [ ] 🟢 Backup otomatis: mongodump + snapshot ES → ke MinIO/ruang lain, uji restore berkala
- [ ] 🟢 HTTPS + domain produksi + HSTS

---

## 7. 🔐 Keamanan

- [ ] ✅ Privacy headers + sanitasi HTML + rate limit + audit log — sudah ada — pertahankan
- [ ] 🟡 Rotasi token: token GitLab `glpat-...` (berlaku s.d. 11 Des) — cabat/rotasi setelah tidak dipakai
- [ ] 🟡 2FA untuk akun admin (opsional tapi disarankan)
- [ ] 🟢 Kredensial produksi terpisah total dari `.env` dev (secret manager / env di deploy)
- [ ] 🟢 Security header tambahan: CSP ketat, HSTS di produksi

---

## 8. 🧪 Test & Kualitas

- [ ] ✅ Sistem test Playwright: API 64 kasus + UI 55 kasus — hijau, idempoten
- [ ] 🟡 Gelombang 2: perluas cakupan modul tipis (announcements, discussions, notifications detail)
- [ ] 🟢 Coverage report + target minimal (mis. 60% service layer)
- [ ] 🟢 Uji beban ringan (autocannon/k6) untuk endpoint panas

---

## 9. 📊 Observability

- [ ] ✅ OTel backend (traces/metrics/logs) + Faro frontend → Grafana Cloud — hidup
- [ ] 🟡 Dashboard tetap: APM `lms-api` + Frontend `lms-web` (simpan sebagai dashboard tetap)
- [ ] 🟡 Alert: error rate > x%, latency p95 > y, disk penuh → notifikasi (email/Telegram)
- [ ] 🟢 Migrasi ke Grafana self-hosted di Dell (cukup ganti `OTEL_EXPORTER_OTLP_ENDPOINT` + `VITE_FARO_URL`)
- [ ] 🟢 Event bisnis kustom: `enroll_berhasil`, `kuis_selesai`, `pembayaran_sukses` → grafik konversi

---

## 10. 💡 Produk (opsi pertumbuhan)

- [ ] 🟢 Halaman akun `/akun/*` yang benar-benar berisi (sekarang modal saja — rute placeholder dihapus)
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
