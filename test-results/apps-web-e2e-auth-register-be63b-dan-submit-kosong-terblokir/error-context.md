# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/auth/register.spec.ts >> Auth — Register >> form register tampil lengkap dan submit kosong terblokir
- Location: apps/web/e2e/auth/register.spec.ts:5:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/register", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { runId } from '../support/fixtures';
  3  | 
  4  | test.describe('Auth — Register', () => {
  5  |   test('form register tampil lengkap dan submit kosong terblokir', async ({ page }) => {
  6  |     await test.step('buka /register', async () => {
> 7  |       await page.goto('/register');
     |                  ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  8  |       await expect(page).toHaveURL(/register/);
  9  |     });
  10 |     await test.step('submit tanpa isi → tidak berpindah halaman (validasi)', async () => {
  11 |       await page.getByRole('button', { name: /daftar/i }).first().click();
  12 |       await page.waitForTimeout(600);
  13 |       await expect(page).toHaveURL(/register/);
  14 |     });
  15 |   });
  16 | 
  17 |   test('email tidak valid → ditolak validasi', async ({ page }) => {
  18 |     await test.step('isi email salah format', async () => {
  19 |       await page.goto('/register');
  20 |       const email = page.getByRole('textbox', { name: /email/i }).first();
  21 |       await email.fill('bukan-email');
  22 |       await page.getByRole('button', { name: /daftar/i }).first().click();
  23 |       await page.waitForTimeout(600);
  24 |       await expect(page).toHaveURL(/register/);
  25 |     });
  26 |   });
  27 | 
  28 |   test('tautan ke login tersedia', async ({ page }) => {
  29 |     await page.goto('/register');
  30 |     await expect(page.getByRole('link', { name: /masuk/i }).first()).toBeVisible();
  31 |     void runId; // runId dipakai spec lain
  32 |   });
  33 | });
  34 | 
```