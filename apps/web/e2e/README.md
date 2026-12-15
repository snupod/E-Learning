# Tes UI LMS (Playwright Browser)

Tes ini memeriksa **tampilan dan alur klik** lewat browser Chromium **headed** — proses berjalan terlihat langkah demi langkah (`test.step` dicetak real-time oleh reporter `list`).

## Menjalankan

```bash
# Semua modul sekaligus (API + web dev server otomatis dinyalakan)
npm -w apps/web run e2e

# Per fitur/modul
npm -w apps/web run e2e -- auth
npm -w apps/web run e2e -- siswa
npm run e2e:mentor      # dari root (alias)
```

- Browser **terlihat** (headed); mode `--headed`/`--ui` bisa ditambahkan sesuai selera
- API target: `API_URL` env (default `http://localhost:3000`); web: `WEB_URL` (default `http://localhost:5173`)
- Trace + video untuk test gagal tersimpan di `playwright-report/` — buka dengan `npx playwright show-report`

## Konvensi

- **Penamaan file**: folder per role/modul (`auth/`, `publik/`, `siswa/`, `mentor/`, `admin/`), file kebab-case `.spec.ts`
- **Judul test**: `describe('<Modul> — <Topik>')` + `it('<aksi> → <hasil diharapkan>')` — Bahasa Indonesia
- **Langkah**: `test.step('<aksi>')` untuk setiap aksi sehingga proses tampil hidup saat run
- **Prasyarat**: data disiapkan idempoten via API proxy (`pastikanKursusTerbit` dkk. di `support/fixtures.ts`) supaya setiap file bisa jalan sendirian maupun sekaligus
- **Alur emas UI**: satu rangkaian serial (login → enroll → belajar → kuis → sertifikat → verifikasi publik) ada di `siswa/belajar.spec.ts`
- **Selektor**: hanya `getByRole`/`getByLabel`/`getByTestId`/teks yang terlihat — dilarang CSS rapuh
- **Login**: selalu lewat UI (`loginSebagai`/`pastiLoginSebagai`) — sekaligus menguji form login
- Gaya kode: ESM, tipe eksplisit, lulus `oxlint` + `prettier`
