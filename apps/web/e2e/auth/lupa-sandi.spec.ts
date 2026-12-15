import { test, expect } from '@playwright/test';

test.describe('Auth — Lupa Kata Sandi', () => {
  test('mode lupa sandi terbuka dari tautan login', async ({ page }) => {
    await test.step('buka /login lalu klik Lupa kata sandi?', async () => {
      await page.goto('/login');
      await page.getByRole('link', { name: 'Lupa kata sandi?' }).click();
      await expect(page).toHaveURL(/mode=forgot/);
    });
  });

  test('email fiktif → pesan generik tanpa membocorkan keberadaan akun', async ({ page }) => {
    await test.step('kirim permintaan pemulihan', async () => {
      await page.goto('/login?mode=forgot');
      await page.getByRole('textbox', { name: /email/i }).fill('tidak-ada-@contoh.id');
      await page.getByRole('button', { name: /kirim/i }).first().click();
    });
    await test.step('pesan periksa-email tampil', async () => {
      await expect(page.getByText(/periksa/i).first()).toBeVisible({ timeout: 9_000 });
    });
    await test.step('tombol kembali tersedia', async () => {
      await expect(page.getByRole('button', { name: /kembali/i }).first()).toBeVisible();
    });
  });
});
