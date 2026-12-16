# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/api/test/sistem.spec.ts >> Sistem — Health, Media, Search, Notifikasi, Audit, SSO >> health publik → semua layanan ok
- Location: apps/api/test/sistem.spec.ts:7:3

# Error details

```
TypeError: apiRequestContext.get: Invalid URL
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { loginAs, auth, runId, ensureKursusTerbit } from './support/api';
  3  | 
  4  | test.describe.configure({ mode: 'serial' });
  5  | 
  6  | test.describe('Sistem — Health, Media, Search, Notifikasi, Audit, SSO', () => {
  7  |   test('health publik → semua layanan ok', async ({ request }) => {
> 8  |     const res = await request.get('/api/health');
     |                               ^ TypeError: apiRequestContext.get: Invalid URL
  9  |     expect(res.status()).toBe(200);
  10 |     const data = await res.json();
  11 |     expect(data.status).toBe('ok');
  12 |     for (const cek of Object.values<{ ok: boolean }>(data.checks)) {
  13 |       expect(cek.ok).toBe(true);
  14 |     }
  15 |   });
  16 | 
  17 |   test('media: presign upload mentor → PUT tersimpan', async ({ request }) => {
  18 |     await test.step('POST /media/presign-upload', async () => {
  19 |       const mentor = await loginAs(request, 'mentor');
  20 |       const res = await request.post('/api/media/presign-upload', {
  21 |         headers: auth(mentor),
  22 |         data: { kind: 'thumbnail', filename: 'uji-sistem.png', contentType: 'image/png', size: 95 },
  23 |       });
  24 |       expect(res.status()).toBeLessThan(300);
  25 |       const { url } = await res.json();
  26 |       await test.step('PUT PNG 1x1 ke presigned URL', async () => {
  27 |         const png = Buffer.from(
  28 |           'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  29 |           'base64',
  30 |         );
  31 |         const put = await request.fetch(url, {
  32 |           method: 'PUT',
  33 |           data: png,
  34 |           headers: { 'Content-Type': 'image/png' },
  35 |         });
  36 |         expect(put.status()).toBeLessThan(300);
  37 |       });
  38 |     });
  39 |   });
  40 | 
  41 |   test('search publik: query kosong → 200; siswa dilarang reindex → 403/404', async ({ request }) => {
  42 |     const res = await request.get('/api/search/courses');
  43 |     expect(res.status()).toBe(200);
  44 |     const student = await loginAs(request, 'student');
  45 |     const reindex = await request.post('/api/admin/search/reindex', { headers: auth(student) });
  46 |     expect([403, 404]).toContain(reindex.status());
  47 |   });
  48 | 
  49 |   test('search admin reindex → 2xx', async ({ request }) => {
  50 |     const admin = await loginAs(request, 'admin');
  51 |     const res = await request.post('/api/admin/search/reindex', { headers: auth(admin), data: {} });
  52 |     expect(res.status()).toBeLessThan(500);
  53 |   });
  54 | 
  55 |   test('notifikasi: baca + tandai dibaca + semuanya + hapus', async ({ request }) => {
  56 |     const student = await loginAs(request, 'student');
  57 |     await test.step('GET unread-count', async () => {
  58 |       const res = await request.get('/api/notifications/unread-count', { headers: auth(student) });
  59 |       expect(res.status()).toBe(200);
  60 |     });
  61 |     await test.step('POST read-all', async () => {
  62 |       const res = await request.post('/api/notifications/read-all', { headers: auth(student) });
  63 |       expect(res.status()).toBeLessThan(500);
  64 |     });
  65 |   });
  66 | 
  67 |   test('audit log admin → 200; siswa → 403', async ({ request }) => {
  68 |     const admin = await loginAs(request, 'admin');
  69 |     const res = await request.get('/api/admin/audit-logs', { headers: auth(admin) });
  70 |     expect(res.status()).toBe(200);
  71 |     const student = await loginAs(request, 'student');
  72 |     const dilarang = await request.get('/api/admin/audit-logs', { headers: auth(student) });
  73 |     expect(dilarang.status()).toBe(403);
  74 |   });
  75 | 
  76 |   test('sso: token untuk mentor → exchange valid', async ({ request }) => {
  77 |     await test.step('POST /auth/sso/token', async () => {
  78 |       const mentor = await loginAs(request, 'mentor');
  79 |       const res = await request.post('/api/auth/sso/token', { headers: auth(mentor) });
  80 |       expect(res.status()).toBeLessThan(300);
  81 |     });
  82 |   });
  83 | 
  84 |   test('prasyarat lintas modul: kursus terbit tersedia untuk pencarian', async ({ request }) => {
  85 |     const kursus = await ensureKursusTerbit(request, `Kursus Sistem Uji ${runId()}`);
  86 |     expect(kursus.id).toBeTruthy();
  87 |   });
  88 | });
  89 | 
```