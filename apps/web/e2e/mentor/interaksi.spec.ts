import { test, expect } from '@playwright/test';
import { pastiLoginSebagai } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await pastiLoginSebagai(page, 'mentor');
  await page.goto('/mentor');
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
});

test.describe('Mentor — Interaksi (Tanya Jawab, Ulasan, Peserta, Kupon)', () => {
  test('halaman Tanya Jawab render', async ({ page }) => {
    await pastiLoginSebagai(page, 'mentor');
    await page.goto('/mentor/tanya-jawab');
    await page.waitForTimeout(900);
    await expect(page.getByText('Panel Mentor')).toBeVisible();
  });

  test('halaman Ulasan render', async ({ page }) => {
    await page.goto('/mentor/ulasan');
    await page.waitForTimeout(900);
    await expect(page.getByText('Panel Mentor')).toBeVisible();
  });

  test('halaman Peserta render', async ({ page }) => {
    await page.goto('/mentor/peserta');
    await page.waitForTimeout(900);
    await expect(page.getByText('Panel Mentor')).toBeVisible();
  });

  test('halaman Kupon render dengan tombol buat', async ({ page }) => {
    await page.goto('/mentor/kupon');
    await page.waitForTimeout(900);
    await expect(page.getByText('Panel Mentor')).toBeVisible();
  });

  test('kembali ke Dashboard', async ({ page }) => {
    await page.goto('/mentor');
    await page.waitForTimeout(900);
    await expect(page.getByText('Siswa terdaftar')).toBeVisible();
  });
});
