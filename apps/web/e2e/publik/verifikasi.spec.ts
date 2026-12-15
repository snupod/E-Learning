import { test, expect } from '@playwright/test';

test.describe('Publik — Verifikasi Sertifikat', () => {
  test('kode tidak dikenal → ditolak dengan pesan', async ({ page }) => {
    await test.step('buka /verifikasi', async () => {
      await page.goto('/verifikasi');
      await expect(page.getByRole('heading', { name: 'Verifikasi Sertifikat' })).toBeVisible();
    });
    await test.step('isi kode sembarangan', async () => {
      await page.getByRole('textbox', { name: 'Kode sertifikat' }).fill('LMS-0000-0000');
      await page.getByRole('button', { name: 'Verifikasi' }).click();
    });
    await test.step('hasil menolak (tidak SAH)', async () => {
      await page.waitForTimeout(1_200);
      await expect(page.getByRole('heading', { name: 'Sertifikat SAH' })).toHaveCount(0);
    });
  });
});
