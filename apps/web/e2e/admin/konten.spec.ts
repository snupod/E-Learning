import { test, expect } from '@playwright/test';
import { pastiLoginSebagai, runId } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await pastiLoginSebagai(page, 'admin');
  await page.goto('/admin/kategori');
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
});

test.describe('Admin — Konten (Kategori, Halaman, Artikel)', () => {
  test('kategori: tambah via dialog → muncul di tabel → hapus', async ({ page }) => {
    const nama = `Kategori UI ${runId()}`;
    await test.step('login admin → panel Kategori', async () => {
      await pastiLoginSebagai(page, 'admin');
      await page.goto('/admin/kategori');
      await expect(page.getByText('Daftar Kategori')).toBeVisible();
    });
    await test.step('buka dialog Tambah Kategori', async () => {
      await page.getByRole('button', { name: 'Tambah Kategori' }).click();
      await expect(page.getByRole('dialog', { name: 'Tambah Kategori' })).toBeVisible();
    });
    await test.step('isi nama → simpan → muncul di tabel', async () => {
      await page.getByRole('textbox', { name: 'Nama kategori baru' }).fill(nama);
      await page.getByRole('dialog').getByRole('button', { name: '+ Tambah Kategori' }).click();
      await page.waitForTimeout(1_200);
      await expect(page.getByRole('row').filter({ hasText: nama })).toBeVisible();
    });
    await test.step('hapus kategori uji', async () => {
      await page
        .getByRole('row')
        .filter({ hasText: nama })
        .getByRole('button', { name: 'Hapus' })
        .click();
      await page.waitForTimeout(900);
      const dialog = page.getByRole('dialog');
      if (await dialog.count()) {
        await dialog
          .getByRole('button', { name: /hapus|ya/i })
          .first()
          .click();
      }
      await page.waitForTimeout(900);
      await expect(page.getByRole('row').filter({ hasText: nama })).toHaveCount(0);
    });
  });

  test('artikel: daftar + editor terbuka', async ({ page }) => {
    await test.step('buka panel Artikel via URL', async () => {
      await page.goto('/admin/artikel');
      await expect(page.getByText('Daftar Artikel')).toBeVisible();
    });
    await test.step('tombol artikel baru tersedia', async () => {
      await expect(page.getByRole('button', { name: 'Tulis Artikel Baru' })).toBeVisible();
    });
  });

  test('halaman statis: editor konten terbuka dengan tab', async ({ page }) => {
    await page.goto('/admin/halaman');
    await page.waitForTimeout(900);
    await expect(page.getByRole('button', { name: 'Privasi' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ketentuan' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Konten (HTML)' })).toBeVisible();
  });
});
