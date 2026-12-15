import { test, expect } from '@playwright/test';
import { loginSebagai, AKUN, SANDI } from '../support/fixtures';

test.describe('Auth — Login', () => {
  test('login benar → diarahkan ke lembar belajar', async ({ page }) => {
    await test.step('buka /login', async () => {
      await page.goto('/login');
      await expect(page).toHaveURL(/login/);
    });
    await test.step('isi kredensial siswa', async () => {
      await page.getByRole('textbox', { name: 'Email' }).fill(AKUN.student);
      await page.getByRole('textbox', { name: 'Password' }).fill(SANDI);
    });
    await test.step('kirim form → mendarat di /belajar', async () => {
      await page.locator('form').getByRole('button', { name: 'Masuk' }).click();
      await expect(page).toHaveURL(/belajar/);
    });
    await test.step('header menampilkan menu akun', async () => {
      await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
    });
  });

  test('login password salah → peringatan muncul', async ({ page }) => {
    await test.step('buka /login dan isi kredensial salah', async () => {
      await page.goto('/login');
      await page.getByRole('textbox', { name: 'Email' }).fill(AKUN.student);
      await page.getByRole('textbox', { name: 'Password' }).fill('sandi-pastinya-salah');
    });
    await test.step('kirim → alert peringatan tampil', async () => {
      await page.locator('form').getByRole('button', { name: 'Masuk' }).click();
      await expect(page.getByRole('alert')).toContainText('Email atau password salah');
    });
  });

  test('toggle lihat sandi → label berubah', async ({ page }) => {
    await page.goto('/login');
    const toggle = page.getByRole('button', { name: 'Perlihatkan kata sandi' });
    await toggle.click();
    await expect(page.getByRole('button', { name: 'Sembunyikan kata sandi' })).toBeVisible();
  });
});
