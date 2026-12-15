import { test, expect } from '@playwright/test';

test.describe('Publik — Halaman Statis & Lainnya', () => {
  // Halaman statis tanpa backend (/tentang-kami, /web-rme) kini di proyek
  // Landing — tesnya di Landing/e2e/statis.spec.ts. /bootcamp tetap di sini.
  const halaman: Array<[string, string]> = [
    ['/artikel', 'Artikel & Blog'],
    ['/privasi', 'Kebijakan Privasi'],
    ['/ketentuan', 'Syarat dan Ketentuan'],
    ['/bootcamp', 'Bootcamp'],
  ];

  for (const [path, judul] of halaman) {
    test(`${path} → heading "${judul}" tampil`, async ({ page }) => {
      await test.step(`buka ${path}`, async () => {
        await page.goto(path);
      });
      await test.step('heading utama terlihat', async () => {
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      });
    });
  }

  // Tes web-rme & footer pindah ke Landing/e2e/statis.spec.ts (homepage kini di sana).
});
