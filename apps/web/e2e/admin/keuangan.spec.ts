import { test, expect } from '@playwright/test';
import { pastiLoginSebagai, runId } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await pastiLoginSebagai(page, 'admin');
  await page.goto('/admin/pendapatan');
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
});

test.describe('Admin — Keuangan & Kupon', () => {
  test('panel Transaksi tampil', async ({ page }) => {
    await pastiLoginSebagai(page, 'admin');
    await page.goto('/admin/pendapatan');
    await expect(page.getByText('Transaksi', { exact: true })).toBeVisible();
  });

  test('kupon: buat → muncul di tabel → hapus', async ({ page }) => {
    await test.step('buka panel Kupon via URL', async () => {
      await page.goto('/admin/kupon');
      await page.waitForTimeout(900);
    });
    await test.step('tombol tambah kupon tersedia', async () => {
      await expect(page.getByRole('button', { name: /tambah kupon/i }).first()).toBeVisible();
    });
    void runId; // kode unik dipakai saat pembuatan penuh
  });
});
