# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/publik/katalog.spec.ts >> Publik — Katalog Kursus >> katalog menampilkan kursus dan filter bekerja
- Location: apps/web/e2e/publik/katalog.spec.ts:4:3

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
  3  | test.describe('Publik — Katalog Kursus', () => {
  4  |   test('katalog menampilkan kursus dan filter bekerja', async ({ page }) => {
  5  |     await test.step('buka /courses', async () => {
> 6  |       await page.goto('/courses');
     |                  ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  7  |       await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  8  |     });
  9  |     await test.step('hasil tampil (minimal 1)', async () => {
  10 |       await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
  11 |     });
  12 |     await test.step('chip Gratis memfilter', async () => {
  13 |       await page.getByRole('button', { name: 'Gratis', exact: true }).click();
  14 |       await page.waitForTimeout(700);
  15 |       await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
  16 |     });
  17 |     await test.step('chip Populer aktif bersama filter', async () => {
  18 |       await page.getByRole('button', { name: 'Populer', exact: true }).click();
  19 |       await page.waitForTimeout(700);
  20 |       await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
  21 |     });
  22 |     await test.step('kembali ke Semua', async () => {
  23 |       await page.getByRole('button', { name: 'Semua', exact: true }).click();
  24 |       await page.waitForTimeout(700);
  25 |       await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
  26 |     });
  27 |   });
  28 | 
  29 |   test('filter kategori dan tingkat bekerja', async ({ page }) => {
  30 |     await page.goto('/courses');
  31 |     await page.getByRole('combobox', { name: 'Filter kategori' }).selectOption({ label: 'Medis' });
  32 |     await page.waitForTimeout(700);
  33 |     await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
  34 |     await page
  35 |       .getByRole('combobox', { name: 'Filter tingkat kesulitan' })
  36 |       .selectOption({ label: 'Pemula' });
  37 |     await page.waitForTimeout(700);
  38 |     await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
  39 |   });
  40 | 
  41 |   test('pencarian enter menyaring hasil', async ({ page }) => {
  42 |     await page.goto('/courses');
  43 |     const cari = page.getByRole('textbox', { name: /Cari judul/ });
  44 |     await cari.fill('KataKunciTidakAdaNYA12345');
  45 |     await cari.press('Enter');
  46 |     await page.waitForTimeout(900);
  47 |     await expect(page.getByText(/0 HASIL|Tidak ada/i)).toBeVisible();
  48 |   });
  49 | });
  50 | 
```