import { test, expect } from '@playwright/test';
import { pastiLoginSebagai, runId } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await pastiLoginSebagai(page, 'admin');
  await page.goto('/admin');
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
});

test.describe('Admin — Dashboard & Review', () => {
  test('login admin → dashboard agregat tampil', async ({ page }) => {
    await test.step('login sebagai admin', async () => {
      await pastiLoginSebagai(page, 'admin');
    });
    await test.step('statistik utama terlihat', async () => {
      await expect(page).toHaveURL(/admin/);
      await expect(page.getByText('Total Kursus')).toBeVisible();
      await expect(page.getByText('Total Pengguna')).toBeVisible();
      await expect(page.getByRole('complementary').getByText('Pendapatan')).toBeVisible();
    });
  });

  test('Review Kursus: antrean tampil', async ({ page }) => {
    await test.step('buka panel Review Kursus', async () => {
      await page.getByRole('complementary').getByRole('button', { name: 'Review Kursus' }).click();
      await expect(page.getByText('Antrean Kursus')).toBeVisible();
    });
  });
});
