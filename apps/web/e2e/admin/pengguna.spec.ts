import { test, expect } from '@playwright/test';
import { pastiLoginSebagai, runId } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await pastiLoginSebagai(page, 'admin');
  await page.goto('/admin/pengguna');
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
});

test.describe('Admin — Manajemen Pengguna', () => {
  test('daftar pengguna + pencarian', async ({ page }) => {
    page.on('response', (r) => {
      if (r.url().includes('/auth/refresh') || r.url().includes('/auth/login'))
        console.warn('NET:', r.request().method(), r.url(), '→', r.status());
    });
    await test.step('buka panel Pengguna via URL', async () => {
      await page.goto('/admin/pengguna');
      await page.waitForTimeout(2_000);

      await page.screenshot({ path: 'debug-pengguna.png', fullPage: true });
      await expect(page.getByText('Daftar Pengguna')).toBeVisible();
    });
    await test.step('cari "uji" → baris akun uji muncul', async () => {
      await page.getByRole('textbox', { name: 'Cari data pada tabel' }).fill('uji-student');
      await page.waitForTimeout(900);
      await expect(page.getByText('uji-student@contoh.id').first()).toBeVisible();
    });
  });

  test('tambah pengguna via dialog → batal', async ({ page }) => {
    await test.step('buka dialog Tambah Pengguna', async () => {
      await page.getByRole('button', { name: 'Tambah Pengguna' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    });
    await test.step('batal menutup dialog', async () => {
      await page.getByRole('dialog').getByRole('button', { name: /batal/i }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });

  test('dialog konfirmasi nonaktifkan terbuka → batal tanpa mengubah akun', async ({ page }) => {
    await test.step('klik Nonaktifkan pada baris uji-mentor', async () => {
      const cari = page.getByRole('textbox', { name: 'Cari data pada tabel' });
      await cari.fill('uji-mentor');
      await page.waitForTimeout(1_000);
      const baris = page.getByRole('row').filter({ hasText: 'uji-mentor@contoh.id' });
      await baris.getByRole('button', { name: 'Nonaktifkan' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    });
    await test.step('batal → akun tetap aktif', async () => {
      await page.getByRole('dialog').getByRole('button', { name: /batal/i }).click();
      await page.waitForTimeout(900);
      await expect(
        page
          .getByRole('row')
          .filter({ hasText: 'uji-mentor@contoh.id' })
          .getByText('aktif', { exact: true }),
      ).toBeVisible();
    });
  });
});
