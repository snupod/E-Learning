# Tes Backend LMS (Playwright APIRequestContext)

Tes ini memeriksa perilaku **backend** lewat HTTP — tanpa browser. Seluruh file mengikuti alur nyata sesuai pemakaian aplikasi.

## Menjalankan

```bash
# Semua modul sekaligus (API otomatis dinyalakan bila belum jalan)
npm -w apps/api run test

# Per fitur/modul
npm -w apps/api run test -- auth
npm -w apps/api run test -- kursus-mentor
npm run test:auth        # dari root (alias)
```

- Target API: `API_URL` env (default `http://localhost:3000`)
- API otomatis dinyalakan oleh `webServer` bila belum berjalan; kalau sudah jalan, dipakai apa adanya

## Konvensi

- **Penamaan file**: kebab-case per modul, akhiran `.spec.ts`
- **Judul test**: `describe('<Modul> — <Topik>')` + `it('<aksi> → <hasil diharapkan>')` — Bahasa Indonesia
- **Langkah**: dibungkus `test.step('<aksi>')` agar proses terlihat di reporter
- **Alur nyata**: test disusun berurutan sesuai pemakaian nyata (kategori dibuat admin → kursus mentor → approve → enroll → …); setiap file memastikan prasyaratnya sendiri via helper `ensure*` di `support/api.ts` (idempotent — aman dijalankan sendirian maupun sekaligus)
- **Data unik**: nama data uji memakai `runId()` per run + dibersihkan setelahnya
- **Role**: positif (boleh) dan negatif (401/403) diuji berdampingan
- **Selektor/klaim**: asersi pada status HTTP + bentuk respons; perilaku tampilan diuji di `apps/web/e2e`
- Gaya kode: ESM, tipe eksplisit, lulus `oxlint` + `prettier`
