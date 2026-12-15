import { test, expect } from '@playwright/test';
import { pastiLoginSebagai } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await pastiLoginSebagai(page, 'admin');
  await page.goto('/admin/sertifikat');
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
});

test.describe('Admin — Sistem (Sertifikat, Audit, Harga AI)', () => {
  test('rekap sertifikat terbit tampil', async ({ page }) => {
    await pastiLoginSebagai(page, 'admin');
    await page.goto('/admin/sertifikat');
    await expect(page.getByText('Rekap Sertifikat Terbit')).toBeVisible();
  });

  test('audit log tampil', async ({ page }) => {
    await page.goto('/admin/audit');
    await expect(page.getByText('Log Aktivitas')).toBeVisible();
  });

  test('harga AI: tabel tarif tampil', async ({ page }) => {
    await page.goto('/admin/ai-pricing');
    await expect(page.getByText('Tarif per 1.000.000 token')).toBeVisible();
  });
});
