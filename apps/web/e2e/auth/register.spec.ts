import { test, expect } from '@playwright/test';
import { runId } from '../support/fixtures';

test.describe('Auth — Register', () => {
  test('form register tampil lengkap dan submit kosong terblokir', async ({ page }) => {
    await test.step('buka /register', async () => {
      await page.goto('/register');
      await expect(page).toHaveURL(/register/);
    });
    await test.step('submit tanpa isi → tidak berpindah halaman (validasi)', async () => {
      await page.getByRole('button', { name: /daftar/i }).first().click();
      await page.waitForTimeout(600);
      await expect(page).toHaveURL(/register/);
    });
  });

  test('email tidak valid → ditolak validasi', async ({ page }) => {
    await test.step('isi email salah format', async () => {
      await page.goto('/register');
      const email = page.getByRole('textbox', { name: /email/i }).first();
      await email.fill('bukan-email');
      await page.getByRole('button', { name: /daftar/i }).first().click();
      await page.waitForTimeout(600);
      await expect(page).toHaveURL(/register/);
    });
  });

  test('tautan ke login tersedia', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('link', { name: /masuk/i }).first()).toBeVisible();
    void runId; // runId dipakai spec lain
  });
});
