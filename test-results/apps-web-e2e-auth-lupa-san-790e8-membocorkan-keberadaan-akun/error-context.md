# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/auth/lupa-sandi.spec.ts >> Auth — Lupa Kata Sandi >> email fiktif → pesan generik tanpa membocorkan keberadaan akun
- Location: apps/web/e2e/auth/lupa-sandi.spec.ts:12:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/login?mode=forgot", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Auth — Lupa Kata Sandi', () => {
  4  |   test('mode lupa sandi terbuka dari tautan login', async ({ page }) => {
  5  |     await test.step('buka /login lalu klik Lupa kata sandi?', async () => {
  6  |       await page.goto('/login');
  7  |       await page.getByRole('link', { name: 'Lupa kata sandi?' }).click();
  8  |       await expect(page).toHaveURL(/mode=forgot/);
  9  |     });
  10 |   });
  11 | 
  12 |   test('email fiktif → pesan generik tanpa membocorkan keberadaan akun', async ({ page }) => {
  13 |     await test.step('kirim permintaan pemulihan', async () => {
> 14 |       await page.goto('/login?mode=forgot');
     |                  ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  15 |       await page.getByRole('textbox', { name: /email/i }).fill('tidak-ada-@contoh.id');
  16 |       await page.getByRole('button', { name: /kirim/i }).first().click();
  17 |     });
  18 |     await test.step('pesan periksa-email tampil', async () => {
  19 |       await expect(page.getByText(/periksa/i).first()).toBeVisible({ timeout: 9_000 });
  20 |     });
  21 |     await test.step('tombol kembali tersedia', async () => {
  22 |       await expect(page.getByRole('button', { name: /kembali/i }).first()).toBeVisible();
  23 |     });
  24 |   });
  25 | });
  26 | 
```