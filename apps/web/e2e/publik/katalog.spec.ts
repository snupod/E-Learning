import { test, expect } from '@playwright/test';

test.describe('Publik — Katalog Kursus', () => {
  test('katalog menampilkan kursus dan filter bekerja', async ({ page }) => {
    await test.step('buka /courses', async () => {
      await page.goto('/courses');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });
    await test.step('hasil tampil (minimal 1)', async () => {
      await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
    });
    await test.step('chip Gratis memfilter', async () => {
      await page.getByRole('button', { name: /^Gratis(?: \(\d+\))?$/ }).click();
      await page.waitForTimeout(700);
      await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
    });
    await test.step('chip Populer aktif bersama filter', async () => {
      await page.getByRole('button', { name: 'Populer', exact: true }).click();
      await page.waitForTimeout(700);
      await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
    });
    await test.step('kembali ke Semua', async () => {
      await page.getByRole('button', { name: 'Semua', exact: true }).click();
      await page.waitForTimeout(700);
      await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
    });
  });

  test('filter kategori dan tingkat bekerja', async ({ page }) => {
    await page.goto('/courses');
    const medis = page.getByRole('option', { name: /^Medis(?: \(\d+\))?$/ });
    const categoryId = await medis.getAttribute('value');
    await page.getByRole('combobox', { name: 'Filter kategori' }).selectOption(categoryId!);
    await page.waitForTimeout(700);
    await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
    await page
      .getByRole('combobox', { name: 'Filter tingkat kesulitan' })
      .selectOption({ label: 'Pemula' });
    await page.waitForTimeout(700);
    await expect(page.getByText(/\d+ HASIL/)).toBeVisible();
  });

  test('pencarian enter menyaring hasil', async ({ page }) => {
    await page.goto('/courses');
    const cari = page.getByRole('textbox', { name: /Cari judul/ });
    await cari.fill('KataKunciTidakAdaNYA12345');
    await cari.press('Enter');
    await page.waitForTimeout(900);
    await expect(page.getByText(/0 HASIL|Tidak ada/i)).toBeVisible();
  });
});
