import { test, expect } from '@playwright/test';

test.describe('Publik — Detail Kursus', () => {
  test('detail kursus tampil dengan kurikulum dan sidebar', async ({ page }) => {
    await test.step('buka kursus dari katalog', async () => {
      await page.goto('/courses');
      await page.waitForTimeout(900);
      const kartu = page.locator('article').first();
      await kartu.getByRole('link').first().click();
      await expect(page).toHaveURL(/\/courses\//);
    });
    await test.step('bagian deskripsi terlihat', async () => {
      await expect(page.getByRole('heading', { name: 'Deskripsi' })).toBeVisible();
    });
    await test.step('kurikulum terlihat', async () => {
      await expect(page.getByRole('heading', { name: 'Kurikulum' })).toBeVisible();
    });
    await test.step('sidebar harga/total materi terlihat', async () => {
      await expect(page.getByText('Total materi')).toBeVisible();
      await expect(page.getByText('Kategori')).toBeVisible();
    });
    await test.step('tombol daftar/masuk tersedia', async () => {
      await expect(
        page.getByRole('button', { name: /Masuk untuk mendaftar|Daftar Sekarang|Mulai Belajar|Lanjutkan/ }),
      ).toBeVisible();
    });
  });

  test('breadcrumb kembali ke katalog', async ({ page }) => {
    await page.goto('/courses');
    await page.waitForTimeout(800);
    await page.locator('article').first().getByRole('link').first().click();
    await expect(page.getByRole('link', { name: 'Katalog' })).toBeVisible();
  });
});
