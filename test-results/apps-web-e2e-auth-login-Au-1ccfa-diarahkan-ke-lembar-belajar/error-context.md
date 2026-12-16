# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/auth/login.spec.ts >> Auth — Login >> login benar → diarahkan ke lembar belajar
- Location: apps/web/e2e/auth/login.spec.ts:5:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/login", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { loginSebagai, AKUN, SANDI } from '../support/fixtures';
  3  | 
  4  | test.describe('Auth — Login', () => {
  5  |   test('login benar → diarahkan ke lembar belajar', async ({ page }) => {
  6  |     await test.step('buka /login', async () => {
> 7  |       await page.goto('/login');
     |                  ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  8  |       await expect(page).toHaveURL(/login/);
  9  |     });
  10 |     await test.step('isi kredensial siswa', async () => {
  11 |       await page.getByRole('textbox', { name: 'Email' }).fill(AKUN.student);
  12 |       await page.getByRole('textbox', { name: 'Password' }).fill(SANDI);
  13 |     });
  14 |     await test.step('kirim form → mendarat di /belajar', async () => {
  15 |       await page.locator('form').getByRole('button', { name: 'Masuk' }).click();
  16 |       await expect(page).toHaveURL(/belajar/);
  17 |     });
  18 |     await test.step('header menampilkan menu akun', async () => {
  19 |       await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
  20 |     });
  21 |   });
  22 | 
  23 |   test('login password salah → peringatan muncul', async ({ page }) => {
  24 |     await test.step('buka /login dan isi kredensial salah', async () => {
  25 |       await page.goto('/login');
  26 |       await page.getByRole('textbox', { name: 'Email' }).fill(AKUN.student);
  27 |       await page.getByRole('textbox', { name: 'Password' }).fill('sandi-pastinya-salah');
  28 |     });
  29 |     await test.step('kirim → alert peringatan tampil', async () => {
  30 |       await page.locator('form').getByRole('button', { name: 'Masuk' }).click();
  31 |       await expect(page.getByRole('alert')).toContainText('Email atau password salah');
  32 |     });
  33 |   });
  34 | 
  35 |   test('toggle lihat sandi → label berubah', async ({ page }) => {
  36 |     await page.goto('/login');
  37 |     const toggle = page.getByRole('button', { name: 'Perlihatkan kata sandi' });
  38 |     await toggle.click();
  39 |     await expect(page.getByRole('button', { name: 'Sembunyikan kata sandi' })).toBeVisible();
  40 |   });
  41 | });
  42 | 
```