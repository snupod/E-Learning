# 🔐 Laporan Security Review White-Box — LMS MediVista

> Tanggal: 26 November 2026 · Cakupan: `apps/api` (backend NestJS) + titik integrasi · Metode: review sumber-ke-perilaku (white-box) + validasi PoC live terhadap API lokal (port 3100, health hijau).
> Alat otomatis: Strix (model lokal `qwen3-strix` via 127.0.0.1:11434) **gagal jalan** — prompt melebihi jendela konteks model — sehingga seluruh temuan di bawah hasil review manual dengan verifikasi eksploitasi langsung. Sumber temuan: kode + uji coba nyata, bukan pattern-matching.

## Ringkasan eksekutif

Tidak ditemukan **satu pun** pelanggaran kontrol akses (IDOR) yang bisa dieksploitasi, tidak ada bypass signature pembayaran, tidak ada injeksi, dan tidak ada kebocoran data lintas-role. Dua kelemahan **doS/pemborosan biaya** ditemukan dan **sudah diperbaiki + diverifikasi ulang** hari ini. Dinding otorisasi (JWT + role + filter kepemilikan di setiap query) terbukti kokoh.

| Tingkat | Jumlah | Status |
|---|---|---|
| Kritis / High (akses data, uang) | 0 | — |
| Medium (biaya/abuse) | 2 | ✅ diperbaiki & terverifikasi PoC ulang |
| Low / robustness | 2 | ✅ diperbaiki & terverifikasi regresi 68/68 |
| Info | 2 | catatan desain |

## Temuan

### P1-1 · Kuota AI tamu bisa dilewati via header palsu — ✅ DIPERBAIKI
- **Lokasi**: `apps/api/src/modules/ai-workspace/ai-guest.controller.ts` (fungsi `ipOf`).
- **Masalah**: endpoint publik `POST /api/ai/guest/message` membaca `X-Forwarded-For` mentah untuk kuota 5×/hari/IP. Klien bebas memalsukan header → kuota tak berarti → tiap request memanggil mesin RAG eksternal (biaya nyata).
- **PoC (sebelum)**: 7/7 request lolos dengan `X-Forwarded-For: 10.9.9.1…7` yang berubah-ubah.
- **Mengapa tetap berbahaya di produksi**: Caddy *menambahkan* (bukan mengganti) XFF klien — entri palsu tetap masuk dan kode mengambil entri pertama.
- **Perbaikan**: berhenti membaca XFF mentah — pakai `req.ip` (Express); trust proxy diatur kondisional via env (lihat P1-2).
- **Verifikasi (sesudah)**: XFF palsu diabaikan; kuota turun tepat pada request ke-6 (HTTP 401) dengan IP asli; request #1-5 tetap sah.

### P1-2 · Trust proxy tidak diatur — dampak dua arah — ✅ DIPERBAIKI
- **Lokasi**: `apps/api/src/main.ts` + `infra/compose.production.yml`.
- **Masalah**: `@nestjs/throttler` memakai `req.ip` (default tracker, terverifikasi di `node_modules/@nestjs/throttler/dist/throttler.guard.js:155`). Tanpa `trust proxy`, di produksi (Caddy di depan) semua klien berbagi IP Caddy → **throttle login 5/menit collapse jadi global** (mass lockout seluruh user). Sebaliknya, mengaktifkan `trust proxy` buta di lingkungan tanpa proxy justru membuat XFF spoofable lagi (Express memercayai peer koneksi).
- **Perbaikan**: `TRUST_PROXY` env — `app.set('trust proxy', 1)` hanya saat di-set; compose produksi men-set `TRUST_PROXY: 'true'` (API memang selalu di belakang Caddy di sana). Dev tanpa env → `req.ip` = IP socket (spoof-proof).
- **Verifikasi**: PoC P1-1 di atas sekaligus membuktikan perilaku dev; konfigurasi produksi mengikuti topologi compose (Caddy satu hop).

### P2-1 · Ukuran upload yang dideklarasikan tidak dipaksakan — ✅ DIPERBAIKI
- **Lokasi**: `apps/api/src/modules/media/media.service.ts` (`presignUpload` → `PutObjectCommand`).
- **Masalah**: presigned **PUT** menandatangani URL, bukan ukuran isi — klien terautentikasi bisa mengunggah jauh melebihi deklarasi (storage abuse/DoS kuota MinIO).
- **Perbaikan (26 Nov)**: `ContentLength: input.size` ikut ditandatangani. Eksperimen langsung membuktikan MinIO memaksa: PUT dengan ukuran sesuai tanda tangan → 200, ukuran berbeda → **403 SignatureDoesNotMatch**. Frontend (10 call site) selalu memakai `file.size` asli — tanpa perubahan client; satu test API yang mendeklarasikan ukuran bohong (95 vs ±70 byte) diperbaiki agar memakai `png.length`.
- **Verifikasi**: regresi API 68/68 lulus dengan enforcement aktif.
- **Prioritas**: medium — hanya user terautentikasi yang bisa memanfaatkan.

### P3-1 · `markRead` notifikasi mengembalikan sukses palsu — ✅ DIPERBAIKI
- **Perbaikan (26 Nov)**: `matchedCount === 0` atau ID tak valid → 404 `Notifikasi tidak ditemukan` (bukan sukses palsu). Regresi 68/68 tetap hijau.
- **Lokasi**: `notifications.service.ts:159` — `updateOne({_id, userId})` tanpa cek `matchedCount`.
- **Bukti PoC**: mentor menandai notifikasi siswa → HTTP 200 `{"success":true}` padahal tidak ada efek.
- **Dampak**: nol (filter `userId` membuatnya no-op — tidak ada kebocoran/kebocoran data). Saran: lempar 404 bila `matchedCount === 0` demi kejujuran API.

### P3-2 · Kuota tamu AI di memori per proses — catatan skala
- Map `hits` hilang saat restart & tidak dibagi antar instance. Saat multi-instance kelak, pindahkan ke Redis (pola `redis-throttle.storage` sudah ada).

### Info
- `GET /media/raw/:prefix/:file` — regex param menolak karakter berbahaya; S3 key datar (bukan path filesystem) → tidak ada traversal. Prefix dibatasi enum gambar publik.
- Semua `*.schema.ts` Zod menolak mass-assignment: `registerSchema` mengunci `role: z.literal('student')`; `updateByAdmin` hanya menerima `role`/`isActive` dari body; patch profil whitelist.

## Yang diuji dan terbukti baik (live PoC)

| Uji | Hasil |
|---|---|
| Siswa → `GET /admin/audit-logs` | 403 ✅ |
| Mentor → `GET /admin/payments` | 403 ✅ |
| Siswa → `GET /users` (daftar akun) | 403 ✅ |
| Semua endpoint ber-`:id` (notifikasi, sesi AI, invoice, rating, kupon, tugas, catatan) | filter `_id` + `userId`/`mentorId` di query — tidak ada IDOR yang bisa dieksploitasi ✅ |
| Kepemilikan notifikasi lintas user | no-op (lihat P3-1), tanpa dampak ✅ |
| Cookie refresh | HttpOnly + SameSite=Lax + `secure` di produksi + path `/api/auth` ✅ |
| Replay token SSO | atomik `usedAt: null` → findOneAndUpdate, sekali-pakai ✅ |
| Pesan login (enumerasi email) | pesan identik "Email atau password salah" ✅ |
| Signature webhook Midtrans + verifikasi nominal | SHA-512 + `gross_amount` dicocokkan (juga teruji regresi 68 kasus) ✅ |
| Escape regex parameter pencarian (`q`) | semua list memakai escape ✅ |

## Batas review

- Gateway Midtrans hanya diuji mode mock/sandbox-lokal — tidak ada transaksi uang nyata.
- TLS/HSTS/CSP berada di Caddyfile (tervalidasi konfigurasi, belum aktif karena produksi belum deploy).
- Review fokus backend; frontend (XSS via konten artikel — sudah disanitasi server-side) dan aplikasi HelpDesk terpisah belum direview.
- Alat Strix belum menghasilkan scan — jalankan ulang dengan model berkonteks lebih besar (mis. host model lain di Ollama) atau Strix Cloud bila ingin validasi kedua otomatis.

## Rekomendasi berikutnya

1. (Medium) Presigned POST + content-length-range untuk upload — ±1 jam.
2. (Low) 404 pada `markRead` tanpa match — 10 menit.
3. Setelah produksi hidup: jalankan ulang scan otomatis + uji dari luar terhadap domain asli.
