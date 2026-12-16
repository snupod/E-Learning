# Sisa kecil web (2026-12-16)

Empat sub-tugas: hapus scaffold `models::User`, format frontend, selaraskan
`AI_APP_URL`, halaman verifikasi sertifikat publik. Batas sentuh: `src/models/**`,
`resources/**`, `src/modules/belajar/handlers/halaman.rs`, `.env` (`AI_APP_URL`
saja), `CATATAN`. `app.rs`/`routes/web.rs`/modul lain/migrasi/`Cargo.toml`/
`package.json` tidak disentuh.

## 1. Scaffold user dihapus

Grep `crate::models::User` / `app::models::` / `UserFactory` di `src/**`,
`tests/**`, `database/**`: **nol rujukan hidup** ke scaffold
`src/models/user.rs`. Semua pemakai sudah ke model identitas
(`crate::modules::identitas::models::User`, termasuk factory-nya sendiri di
modul identitas); `tests/welcome.rs` tidak memakai model sama sekali.

- `src/models/user.rs` dihapus; `src/models/mod.rs` dikosongkan (re-export
  `User`/`UserFactory` dibersihkan).
- `src/lib.rs` masih `pub mod models;` — `lib.rs` di luar batas sentuh,
  modul kosong tetap terkompilasi. Integrator boleh mencabut deklarasinya.

Bukti: `cargo test` penuh sesudahnya hijau (butir Verifikasi).

## 2. Format frontend (`npm run check:fix`)

`npm run check:fix` dijalankan, lalu `git status --porcelain`. Catatan:
`apps/lms` **seluruhnya untracked** di git (`git ls-files apps/lms` = 0), jadi
`git checkout` tidak mungkin; empat berkas non-JS yang tersentuh formatter
dipulihkan dari snapshot byte pra-format dan hash SHA-256 diverifikasi identik:
`.gitattributes`, `.gitignore`, `.github/workflows/ci.yml`,
`CATATAN/2026-12-16-config-section.md`. `Cargo.toml`/`package.json`/
`tsconfig.json`/`vite.config.ts` tidak berubah (hash sama).

Berkas terformat dan **dipertahankan** (JS/TS, sesuai pengecualian tugas):
50 berkas.

- `resources/js` (11): `pages/Admin/Pembayaran.tsx`, `pages/Ai/Tagihan.tsx`,
  `pages/Ai/Workspace.tsx`, `pages/Auth/KodeForm.tsx`,
  `pages/Belajar/BelajarSaya.tsx`, `pages/Belajar/SertifikatSaya.tsx`,
  `pages/Mentor/Peserta.tsx`, `pages/Mentor/TanyaJawab.tsx`,
  `pages/Mentor/Ulasan.tsx`, `pages/Profil/ProfilSaya.tsx`,
  `pages/Public/Contact.tsx`.
- `scripts/konversi` (39 `.mjs`): `konversi.mjs`, `lib.mjs`, `uji.mjs`, dan
  36 berkas `koleksi/` (`ai_credit_ledger`, `ai_orders`,
  `ai_pricing_settings`, `ai_sessions`, `ai_subscriptions`, `ai_usage_daily`,
  `announcements`, `articles`, `assignments`, `assignment_submissions`,
  `audit_logs`, `auth_otps`, `categories`, `certificates`,
  `contact_messages`, `coupons`, `courses`, `discussion_threads`,
  `earnings_ledger`, `email_challenges`, `enrollments`, `lectures`,
  `lecture_progress`, `notes`, `notifications`, `payment_invoices`,
  `payout_requests`, `quiz_attempts`, `ratings`, `refresh_sessions`,
  `sections`, `site_pages`, `sso_tokens`, `subsections`, `transactions`,
  `users`). Deviasi dicatat: `scripts/**` di luar daftar BOLEH umum, tetapi
  butir 2 secara eksplisit mempertahankan berkas JS/TS/CSS di mana pun.

Hasil `npm run check` sesudahnya: **format lulus semua 104 berkas, 0 error**;
exit 1 hanya oleh 1 warning lint non-format pra-ada
`eslint(no-unreachable)` di `scripts/konversi/koleksi/audit_logs.mjs:38`
(`void mentah;`) — di luar batas sentuh (logika script konversi), dilaporkan.

## 3. `AI_APP_URL` diselaraskan ke origin monolith

Grep `AI_APP_URL` di `src/**` — dua pemakai:

1. `src/modules/pembayaran/actions.rs:131,1054` — callback Snap checkout AI:
   `format!("{}/billing/finish", cfg.ai_app_url)`.
2. `src/modules/identitas/actions.rs:1016,1021` — SSO:
   `domain::sso::url_pengembalian` = `{AI_APP_URL}/callback?token=...`.

Perubahan: satu baris di `.env` — `AI_APP_URL=http://localhost:8000`,
menyalin origin `APP_URL` yang sudah ada di `.env` yang sama (port dibaca,
tidak ditebak; sebelumnya variabel absen dan fallback kode
`http://localhost:5174` untuk app AI terpisah). Nilai `.env` lain tak diubah.

**Temuan (kode belum benar, perbaikan di luar batas sentuh):** dengan origin
monolith, callback billing menjadi `http://localhost:8000/billing/finish` —
rute itu **tidak ada** di monolith (halaman billing = `GET /ai/billing`,
terautentikasi, di modul ai). URL benar-benar rusak untuk finish checkout AI,
tetapi memperbaikinya butuh satu baris di
`src/modules/pembayaran/actions.rs:1054` (suffix `/billing/finish` →
`/ai/billing`) — modul pembayaran dilarang disentuh sesi ini, jadi **tidak
diubah** dan dilaporkan ke integrator. Hal yang sama untuk SSO:
`{AI_APP_URL}/callback` tidak punya rute GET di monolith (penukaran token =
`POST /sso/exchange` identitas); bila SSO ke app eksternal memang tak lagi
dipakai, redirect itu yatim — keputusan integrator di modul identitas.

## 4. Halaman verifikasi sertifikat publik

Port `apps/web/src/pages/Verify.tsx` (verifikasi sertifikat, **bukan** email;
tidak bentrok `/verify-email` identitas):

- Handler di `src/modules/belajar/handlers/halaman.rs`: DTO
  `VerifikasiHalamanDto`, `halaman_verifikasi()` tipis di atas
  `actions::verifikasi_kode` existing (publik by code; email pemegang sudah
  disamarkan di actions). Kode kosong = formulir saja; format salah =
  prop `galat` (pesan actions), bukan halaman error; tak ditemukan =
  `hasil.valid=false`.
- Rute ditambah ke `routes_halaman` existing **di luar** grup `Authenticate`:
  `GET /verifikasi-sertifikat?code=` dan `GET /verifikasi-sertifikat/{code}`
  (pola query mengikuti API lama `GET /certificates/verify?code=`).
  `routes/web.rs` tak disentuh (registrasi `routes_halaman` belajar sudah ada).
- Komponen `resources/js/pages/Belajar/VerifikasiSertifikat.tsx`: props
  `{ kode, hasil, galat }` dari handler, tanpa axios; submit GET via Inertia
  `useForm` (trim + huruf besar, paritas lama); tampil SAH (pemegang/email/
  kursus/mentor/terbit via `formatTanggal`) atau TIDAK DITEMUKAN; layout
  `AppLayout` default menggantikan Header lama.

Bukti: `route:list` memuat kedua rute; smoke server sesaat
(`SESSION_DRIVER=memory`, port 8124, lalu dimatikan): tanpa kode = 200,
`?code=xyz` = 200 dengan galat "Format kode tidak valid",
`/verifikasi-sertifikat/LMS-AAAA-AAAA` = 200 memuat komponen
`Belajar/VerifikasiSertifikat`.

## Verifikasi

Di `apps/lms`:

- `cargo test` penuh: **393 passed, 0 failed, 8 ignored** (jumlah suite dari
  log; run pertama lewat pipeline PowerShell terputus di tengah, run ulang
  bersih exit 0). Sesudah format JS: `belajar_web` + `batas_modul` hijau.
- `cargo clippy --all-targets -- -D warnings`: exit 0.
- `cargo fmt --check`: bersih.
- `npm run types:check`: exit 0.
- `npm run check`: format lulus 104 berkas; sisa merah hanya warning lint
  non-format `audit_logs.mjs:38` (butir 2).

## Blocker / lanjutan integrator

1. Perbaiki suffix callback AI di `pembayaran/actions.rs:1054` →
   `{AI_APP_URL}/ai/billing` (atau `{}/ai/billing` dengan origin monolith);
   putuskan nasib callback SSO `{AI_APP_URL}/callback` di identitas.
2. Cabut `pub mod models;` di `src/lib.rs` bila modul kosong ingin dibersihkan
   penuh (butir 1).
3. Warning `no-unreachable` `scripts/konversi/koleksi/audit_logs.mjs:38`.
