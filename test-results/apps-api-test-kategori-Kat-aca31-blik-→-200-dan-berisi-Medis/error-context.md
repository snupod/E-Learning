# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/api/test/kategori.spec.ts >> Kategori — CRUD penuh >> daftar kategori publik → 200 dan berisi Medis
- Location: apps/api/test/kategori.spec.ts:10:3

# Error details

```
TypeError: apiRequestContext.get: Invalid URL
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { loginAs, auth, runId } from './support/api';
  3  | 
  4  | test.describe.configure({ mode: 'serial' });
  5  | 
  6  | test.describe('Kategori — CRUD penuh', () => {
  7  |   const nama = `Kategori Uji ${runId()}`;
  8  |   let id = '';
  9  | 
  10 |   test('daftar kategori publik → 200 dan berisi Medis', async ({ request }) => {
> 11 |     const res = await request.get('/api/categories');
     |                               ^ TypeError: apiRequestContext.get: Invalid URL
  12 |     expect(res.status()).toBe(200);
  13 |     const items = await res.json();
  14 |     expect(Array.isArray(items)).toBe(true);
  15 |   });
  16 | 
  17 |   test('buat kategori (admin) → tersimpan dengan slug otomatis', async ({ request }) => {
  18 |     await test.step('POST /admin/categories', async () => {
  19 |       const admin = await loginAs(request, 'admin');
  20 |       const res = await request.post('/api/admin/categories', {
  21 |         headers: auth(admin),
  22 |         data: { name: nama },
  23 |       });
  24 |       expect(res.status()).toBeLessThan(300);
  25 |       const data = await res.json();
  26 |       id = data.id;
  27 |       expect(data.slug).toBeTruthy();
  28 |     });
  29 |     await test.step('kategori baru muncul di daftar publik', async () => {
  30 |       const list = await (await request.get('/api/categories')).json();
  31 |       expect(list.some((k: { id: string }) => k.id === id)).toBe(true);
  32 |     });
  33 |   });
  34 | 
  35 |   test('ubah nama kategori → berubah', async ({ request }) => {
  36 |     const admin = await loginAs(request, 'admin');
  37 |     const res = await request.patch(`/api/admin/categories/${id}`, {
  38 |       headers: auth(admin),
  39 |       data: { name: `${nama} Revisi` },
  40 |     });
  41 |     expect(res.status()).toBeLessThan(300);
  42 |   });
  43 | 
  44 |   test('buat kategori tanpa auth → 401/403', async ({ request }) => {
  45 |     const res = await request.post('/api/admin/categories', { data: { name: 'Liar' } });
  46 |     expect([401, 403]).toContain(res.status());
  47 |   });
  48 | 
  49 |   test('hapus kategori → hilang dari daftar', async ({ request }) => {
  50 |     await test.step('DELETE /admin/categories/:id', async () => {
  51 |       const admin = await loginAs(request, 'admin');
  52 |       const res = await request.delete(`/api/admin/categories/${id}`, { headers: auth(admin) });
  53 |       expect(res.status()).toBeLessThan(300);
  54 |     });
  55 |     await test.step('daftar publik tidak lagi memuatnya', async () => {
  56 |       const list = await (await request.get('/api/categories')).json();
  57 |       expect(list.some((k: { id: string }) => k.id === id)).toBe(false);
  58 |     });
  59 |   });
  60 | });
  61 | 
```