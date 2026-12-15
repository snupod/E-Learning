import { expect, test } from '@playwright/test';
import { AKUN, SANDI } from './fixtures';

/**
 * Setup otentikasi: login sekali per role lewat UI, simpan storageState
 * (cookie refresh + localStorage) ke .auth/<role>.json — dipakai semua
 * test lewat project dependencies sehingga test tidak perlu login ulang.
 */
for (const [role, email] of Object.entries(AKUN)) {
  test(`login sebagai ${role}`, async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(SANDI);
    await page.locator('form').getByRole('button', { name: 'Masuk' }).click();
    await page.waitForTimeout(1_500);
    await expect(page).not.toHaveURL(/login/);
    await page.context().storageState({ path: `.auth/${role}.json` });
  });
}
