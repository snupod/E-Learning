# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/publik/verifikasi.spec.ts >> Publik — Verifikasi Sertifikat >> kode tidak dikenal → ditolak dengan pesan
- Location: apps/web/e2e/publik/verifikasi.spec.ts:4:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/verifikasi", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Publik — Verifikasi Sertifikat', () => {
  4  |   test('kode tidak dikenal → ditolak dengan pesan', async ({ page }) => {
  5  |     await test.step('buka /verifikasi', async () => {
> 6  |       await page.goto('/verifikasi');
     |                  ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  7  |       await expect(page.getByRole('heading', { name: 'Verifikasi Sertifikat' })).toBeVisible();
  8  |     });
  9  |     await test.step('isi kode sembarangan', async () => {
  10 |       await page.getByRole('textbox', { name: 'Kode sertifikat' }).fill('LMS-0000-0000');
  11 |       await page.getByRole('button', { name: 'Verifikasi' }).click();
  12 |     });
  13 |     await test.step('hasil menolak (tidak SAH)', async () => {
  14 |       await page.waitForTimeout(1_200);
  15 |       await expect(page.getByRole('heading', { name: 'Sertifikat SAH' })).toHaveCount(0);
  16 |     });
  17 |   });
  18 | });
  19 | 
```