# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/admin/pengguna.spec.ts >> Admin — Manajemen Pengguna >> daftar pengguna + pencarian
- Location: apps/web/e2e/admin/pengguna.spec.ts:7:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/admin/pengguna", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { pastiLoginSebagai, runId } from '../support/fixtures';
  3  | 
  4  | test.describe.configure({ mode: 'serial' });
  5  | 
  6  | test.describe('Admin — Manajemen Pengguna', () => {
  7  |   test('daftar pengguna + pencarian', async ({ page }) => {
  8  |     page.on('response', (r) => {
  9  |       if (r.url().includes('/auth/refresh') || r.url().includes('/auth/login'))
  10 |         console.warn('NET:', r.request().method(), r.url(), '→', r.status());
  11 |     });
  12 |     await test.step('buka panel Pengguna via URL', async () => {
> 13 |       await page.goto('/admin/pengguna');
     |                  ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  14 |       await page.waitForTimeout(2_000);
  15 |       
  16 |       await page.screenshot({ path: 'debug-pengguna.png', fullPage: true });
  17 |       await expect(page.getByText('Daftar Pengguna')).toBeVisible();
  18 |     });
  19 |     await test.step('cari "uji" → baris akun uji muncul', async () => {
  20 |       await page.getByRole('textbox', { name: 'Cari data pada tabel' }).fill('uji');
  21 |       await page.waitForTimeout(900);
  22 |       await expect(page.getByText('uji-student@contoh.id').first()).toBeVisible();
  23 |     });
  24 |   });
  25 | 
  26 |   test('tambah pengguna via dialog → batal', async ({ page }) => {
  27 |     await test.step('buka dialog Tambah Pengguna', async () => {
  28 |       await page.getByRole('button', { name: 'Tambah Pengguna' }).click();
  29 |       await expect(page.getByRole('dialog')).toBeVisible();
  30 |     });
  31 |     await test.step('batal menutup dialog', async () => {
  32 |       await page.getByRole('dialog').getByRole('button', { name: /batal/i }).click();
  33 |       await expect(page.getByRole('dialog')).toHaveCount(0);
  34 |     });
  35 |   });
  36 | 
  37 |   test('siklus nonaktifkan → aktifkan akun uji', async ({ page }) => {
  38 |     await test.step('nonaktifkan akun uji-mentor', async () => {
  39 |       const baris = page.getByRole('row').filter({ hasText: 'uji-mentor@contoh.id' });
  40 |       await baris.getByRole('button', { name: 'Nonaktifkan' }).click();
  41 |       const dialog = page.getByRole('dialog');
  42 |       await dialog.getByRole('button', { name: /nonaktifkan/i }).first().click();
  43 |       await page.waitForTimeout(1_200);
  44 |     });
  45 |     await test.step('aktifkan kembali', async () => {
  46 |       const baris = page.getByRole('row').filter({ hasText: 'uji-mentor@contoh.id' });
  47 |       await baris.getByRole('button', { name: /aktifkan/i }).click();
  48 |       const dialog = page.getByRole('dialog');
  49 |       if (await dialog.count()) {
  50 |         await dialog.getByRole('button', { name: /aktifkan|ya/i }).first().click();
  51 |       }
  52 |       await page.waitForTimeout(1_200);
  53 |       await expect(
  54 |         page.getByRole('row').filter({ hasText: 'uji-mentor@contoh.id' }).getByText('aktif'),
  55 |       ).toBeVisible();
  56 |     });
  57 |   });
  58 | });
  59 | 
```