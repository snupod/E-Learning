## Konteks

Model test milik pemilik: **semua memakai Playwright** — tes **API** (cek backend) via **Playwright APIRequestContext** (HTTP tanpa browser), tes **Web** via **browser Playwright**. Tersimpan di folder masing-masing app. Dua cara jalan: **per fitur** atau **sekaligus**. Test disusun **mengikuti alur nyata berurutan** (contoh: membangun kursus menuntut kategori yang dibuat admin lebih dulu) agar tidak error. Mencakup semua fitur, rapi per modul, konvensi penamaan & gaya tulis ketat.

## Struktur folder

```
apps/api/test/                 → tes BACKEND (Playwright request, tanpa browser)
  support/api.ts               → loginAs(role), ensureKategori(), ensureKursus(), dst.
  auth.spec.ts
  pengguna.spec.ts
  kategori.spec.ts
  kursus-mentor.spec.ts        (bangun kursus: kategori→kursus→kurikulum→tugas→submit)
  kursus-admin.spec.ts         (approve/reject/featured, alur lanjutan kursus-mentor)
  belajar.spec.ts              (enroll→progres→kuis→nilai→sertifikat→verifikasi)
  transaksi.spec.ts            (checkout→dev-settle→invoice→webhook→kupon)
  konten.spec.ts               (artikel, pages, kontak)
  sistem.spec.ts               (health, media, search, notifikasi, audit, sso)
  README.md

apps/web/e2e/                  → tes UI (browser Playwright, headed)
  support/fixtures.ts          → loginSebagai(role) via UI + ensureData via request
  auth/login.spec.ts, register.spec.ts, lupa-sandi.spec.ts
  publik/landing.spec.ts, katalog.spec.ts, detail-kursus.spec.ts, verifikasi.spec.ts, halaman-statis.spec.ts
  siswa/belajar.spec.ts, kuis.spec.ts, catatan-diskusi.spec.ts, ulasan.spec.ts, modal-akun.spec.ts
  mentor/dashboard.spec.ts, kelola-kursus.spec.ts (alur bangun kursus penuh via UI), tugas.spec.ts, interaksi.spec.ts
  admin/dashboard.spec.ts, review-kursus.spec.ts, pengguna.spec.ts, keuangan.spec.ts, konten.spec.ts, sistem.spec.ts
  README.md
```

## Cara menjalankan (dua cara, didokumentasikan di README)

- **Per fitur**: `npx playwright test auth` (satu file/folder modul saja) — prasyarat otomatis dijamin oleh helper `ensure*`
- **Sejalur sekaligus**: `npm run test` (API) / `npm run e2e` (web) — menjalankan seluruh modul berurutan sesuai alur hidup

## Kunci agar alur tidak error (pola `ensure`)

- Setiap file test **memastikan prasyaratnya sendiri** lewat helper `ensure*` (cek dulu → buat bila belum ada): `ensureKategori()` sebelum kursus; `ensureKursusDraft()` sebelum kurikulum; `ensureKursusTerbit()` sebelum enroll, dst.
- Karena itu file apapun bisa jalan **sendirian** maupun **sekaligus** tanpa tabrakan
- **Alur emas (golden path) via UI penuh** untuk satu rangkaian: admin buat kategori → mentor bangun kursus → ajukan → admin approve → siswa enroll → belajar → kuis → sertifikat → verifikasi (sesuai contoh pemilik: "bangun course perlu kategori di admin dulu")
- `test.describe.configure({ mode: 'serial' })` untuk file yang berantai; data unik per run (`uji-<modul>-<runid>`) + pembersihan

## Konvensi penamaan & gaya tulis

- File: kebab-case per modul, akhiran `.spec.ts`
- Judul: Bahasa Indonesia, pola `describe('<Modul> — <Topik>')` + `it('<aksi> → <hasil>')`
- Setiap langkah dibungkus `test.step('<aksi>')` → **proses tampil hidup** saat berjalan (reporter `list`, browser **headed** agar terlihat, `trace` + `video` retain-on-failure)
- Selektor stabil: `getByRole`/`getByLabel`/`getByTestId`; dilarang CSS rapuh
- API test: `request` fixture Playwright (`playwright.request.newContext` di support), baseURL via env
- Pembatasan tugas: API test = data/HTTP/role; Web test = tampilan/alur klik — tidak saling mengulang

## Langkah implementasi

1. Tooling: install `@playwright/test` (root atau masing-masing app) + `playwright install chromium`; dua config: `apps/api/playwright.config.ts` (testDir `./test`, tanpa browser) dan `apps/web/playwright.config.ts` (testDir `./e2e`, headed chromium, trace+video)
2. Scripts: `apps/api` → `test` (+`test:auth` dst. per modul contoh), `apps/web` → `e2e`; root → `test`, `test:e2e`, `test:modul <nama>` (pola per fitur)
3. Support layer: `apps/api/test/support/api.ts` + `apps/web/e2e/support/fixtures.ts` (loginSebagai via UI, ensure* via request)
4. Tulis test per modul mengikuti daftar fitur audit (169 endpoint / 24 modul; halaman dari App.tsx), urutan: Auth → Kategori/Kursus → Belajar/Sertifikat → Transaksi → Konten/Sistem — API dulu lalu padanan UI-nya
5. README konvensi + cara jalan di kedua folder

## Verifikasi

1. `npm -w apps/api run test` (sekaligus) hijau; `npx playwright test kursus-mentor` (per fitur) hijau sendirian
2. `npm -w apps/web run e2e` — browser terlihat berjalan langkah demi langkah (`test.step` tampil), laporan HTML + trace/video untuk gagal
3. Jalankan 2× — idempotent (ensure* + data unik + pembersihan)
4. `npm run build` tetap hijau