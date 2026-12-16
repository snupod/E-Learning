# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/publik/detail-kursus.spec.ts >> Publik — Detail Kursus >> detail kursus tampil dengan kurikulum dan sidebar
- Location: apps/web/e2e/publik/detail-kursus.spec.ts:4:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/courses", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Publik — Detail Kursus', () => {
  4  |   test('detail kursus tampil dengan kurikulum dan sidebar', async ({ page }) => {
  5  |     await test.step('buka kursus dari katalog', async () => {
> 6  |       await page.goto('/courses');
     |                  ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  7  |       await page.waitForTimeout(900);
  8  |       const kartu = page.locator('article').first();
  9  |       await kartu.getByRole('link').first().click();
  10 |       await expect(page).toHaveURL(/\/courses\//);
  11 |     });
  12 |     await test.step('bagian deskripsi terlihat', async () => {
  13 |       await expect(page.getByRole('heading', { name: 'Deskripsi' })).toBeVisible();
  14 |     });
  15 |     await test.step('kurikulum terlihat', async () => {
  16 |       await expect(page.getByRole('heading', { name: 'Kurikulum' })).toBeVisible();
  17 |     });
  18 |     await test.step('sidebar harga/total materi terlihat', async () => {
  19 |       await expect(page.getByText('Total materi')).toBeVisible();
  20 |       await expect(page.getByText('Kategori')).toBeVisible();
  21 |     });
  22 |     await test.step('tombol daftar/masuk tersedia', async () => {
  23 |       await expect(
  24 |         page.getByRole('button', { name: /Masuk untuk mendaftar|Daftar Sekarang/ }),
  25 |       ).toBeVisible();
  26 |     });
  27 |   });
  28 | 
  29 |   test('breadcrumb kembali ke katalog', async ({ page }) => {
  30 |     await page.goto('/courses');
  31 |     await page.waitForTimeout(800);
  32 |     await page.locator('article').first().getByRole('link').first().click();
  33 |     await expect(page.getByRole('link', { name: 'Katalog' })).toBeVisible();
  34 |   });
  35 | });
  36 | 
```