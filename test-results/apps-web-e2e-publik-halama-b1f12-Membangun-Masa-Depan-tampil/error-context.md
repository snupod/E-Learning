# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/publik/halaman-statis.spec.ts >> Publik — Halaman Statis & Lainnya >> /tentang-kami → heading "Membangun Masa Depan" tampil
- Location: apps/web/e2e/publik/halaman-statis.spec.ts:13:5

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/tentang-kami", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Publik — Halaman Statis & Lainnya', () => {
  4  |   const halaman: Array<[string, string]> = [
  5  |     ['/artikel', 'Artikel & Blog'],
  6  |     ['/tentang-kami', 'Membangun Masa Depan'],
  7  |     ['/privasi', 'Kebijakan Privasi'],
  8  |     ['/ketentuan', 'Syarat dan Ketentuan'],
  9  |     ['/bootcamp', 'Bootcamp'],
  10 |   ];
  11 | 
  12 |   for (const [path, judul] of halaman) {
  13 |     test(`${path} → heading "${judul}" tampil`, async ({ page }) => {
  14 |       await test.step(`buka ${path}`, async () => {
> 15 |         await page.goto(path);
     |                    ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  16 |       });
  17 |       await test.step('heading utama terlihat', async () => {
  18 |         await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  19 |       });
  20 |     });
  21 |   }
  22 | 
  23 |   test('web-rme menampilkan halaman segera hadir', async ({ page }) => {
  24 |     await page.goto('/web-rme');
  25 |     await expect(page.getByText('Segera Hadir')).toBeVisible();
  26 |   });
  27 | 
  28 |   test('footer berisi tautan penting', async ({ page }) => {
  29 |     await page.goto('/');
  30 |     await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Cek Validasi Sertifikat' })).toBeVisible();
  31 |     await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Hubungi Kami' })).toBeVisible();
  32 |   });
  33 | });
  34 | 
```