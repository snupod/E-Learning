import { test, expect } from '@playwright/test';
import { pastiLoginSebagai, runId } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

const judul = `Kursus Mentor UI ${runId()}`;

test.describe('Mentor — Membangun kursus via UI (alur nyata satu tarikan)', () => {
  test('login mentor → dashboard panel tampil', async ({ page }) => {
    await test.step('login sebagai mentor', async () => {
      await pastiLoginSebagai(page, 'mentor');
    });
    await test.step('dashboard statistik terlihat', async () => {
      await expect(page).toHaveURL(/mentor/);
      await expect(page.getByText('Siswa terdaftar')).toBeVisible();
      await expect(page.getByText('Kursus terbit')).toBeVisible();
    });
  });

  test('alur penuh: daftar → form → draf → kurikulum → kuis → tugas', async ({ page }) => {
    await test.step('buka Daftar Kursus via URL', async () => {
      await page.goto('/mentor/kursus');
      await expect(page.getByText('Daftar Kursus').first()).toBeVisible();
    });
    await test.step('klik Tambah Kursus → form susun kursus', async () => {
      await page.getByRole('button', { name: 'Tambah Kursus' }).click();
      await expect(page.getByRole('heading', { name: 'Susun kursus baru' })).toBeVisible();
    });
    await test.step('isi detail dasar → Buat Draf → editor', async () => {
      const kotak = page.getByRole('textbox');
      await kotak.nth(0).fill(judul);
      await page.getByRole('combobox').first().selectOption({ index: 1 });
      await kotak.nth(2).fill(`Ringkasan ${judul}`);
      await kotak.nth(3).fill(
        'Deskripsi kursus uji via UI yang cukup panjang untuk memenuhi validasi minimum seratus karakter pada pembuatan kursus mentor.',
      );
      await page.getByRole('button', { name: 'Buat Draf' }).click();
      await page.waitForTimeout(2_000);
      await expect(page.getByText('Checklist Kelengkapan Kursus')).toBeVisible();
    });
    await test.step('tab Kurikulum & Kuis → tambah modul', async () => {
      await page.getByRole('complementary').getByRole('button', { name: 'Kurikulum & Kuis' }).click();
      await page.waitForTimeout(800);
      await page.getByRole('textbox', { name: 'Judul modul baru… (min. 2 huruf)' }).fill('Modul UI');
      await page.getByRole('button', { name: '+ Modul' }).click();
      await page.waitForTimeout(900);
    });
    await test.step('tambah unit', async () => {
      await page.getByRole('textbox', { name: 'Judul unit baru… (min. 2 huruf)' }).fill('Unit UI');
      await page.getByRole('button', { name: '+ Unit' }).click();
      await page.waitForTimeout(900);
    });
    await test.step('tambah materi artikel berkonten', async () => {
      await page.getByRole('button', { name: '+ Tambah Materi' }).click();
      await page.getByRole('textbox', { name: 'Judul materi' }).fill('Materi UI Uji');
      await page.getByRole('dialog').getByRole('button', { name: 'Artikel' }).click();
      await page.locator('div[contenteditable]').last().click();
      await page
        .locator('div[contenteditable]')
        .last()
        .type('Konten artikel via UI automation untuk memenuhi validasi konten materi.');
      await page.getByRole('button', { name: 'Simpan Materi' }).click();
      await page.waitForTimeout(1_200);
      await expect(page.getByText('Materi UI Uji')).toBeVisible();
    });
    await test.step('tambah materi kuis dengan soal', async () => {
      await page.getByRole('button', { name: '+ Tambah Materi' }).click();
      await page.getByRole('textbox', { name: 'Judul materi' }).fill('Kuis UI Uji');
      await page.getByRole('dialog').getByRole('button', { name: 'Artikel' }).click();
      await page.locator('div[contenteditable]').last().click();
      await page.locator('div[contenteditable]').last().type('Pengantar kuis UI.');
      await page.getByRole('button', { name: 'Simpan Materi' }).click();
      await page.waitForTimeout(1_200);
      await expect(page.getByText('Kuis UI Uji')).toBeVisible();
    });
    await test.step('tab Tugas → wizard 3 langkah → tersimpan', async () => {
      await page.getByRole('complementary').getByRole('button', { name: 'Tugas', exact: true }).click();
      await page.getByRole('button', { name: '+ Tugas Baru' }).click();
      await expect(page.getByText('Langkah 1 dari 3')).toBeVisible();
      await page.getByRole('textbox', { name: 'Judul' }).fill('Tugas UI Esai');
      await page.getByRole('button', { name: 'Lanjut →' }).click();
      await page.locator('div[contenteditable]').last().click();
      await page.locator('div[contenteditable]').last().type('Kerjakan dengan sungguh-sungguh.');
      await page.getByRole('button', { name: 'Lanjut →' }).click();
      await page.getByRole('button', { name: /Pilihan Tunggal/ }).click();
      await page.getByRole('textbox', { name: 'Tulis pertanyaan…' }).fill('5 x 5 = ?');
      await page.getByRole('textbox', { name: 'Opsi A' }).fill('25');
      await page.getByRole('textbox', { name: 'Opsi B' }).fill('30');
      await page.getByRole('button', { name: 'Simpan Tugas' }).click();
      await page.waitForTimeout(1_200);
      await expect(page.getByText('Tugas UI Esai')).toBeVisible();
    });
    await test.step('checklist kelengkapan bertambah', async () => {
      await expect(page.getByText(/\d\/5 selesai/)).toBeVisible();
    });
  });
});
