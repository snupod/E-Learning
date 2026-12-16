# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/publik/landing.spec.ts >> Publik — Landing >> menu Produk menampilkan dropdown
- Location: apps/web/e2e/publik/landing.spec.ts:26:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Publik — Landing', () => {
  4  |   test('halaman utama render penuh', async ({ page }) => {
  5  |     await test.step('buka /', async () => {
  6  |       await page.goto('/');
  7  |     });
  8  |     await test.step('hero terlihat', async () => {
  9  |       await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  10 |     });
  11 |     await test.step('menu navigasi tersedia', async () => {
  12 |       await expect(page.getByRole('button', { name: 'Produk' })).toBeVisible();
  13 |       await expect(page.getByRole('link', { name: 'Artikel' })).toBeVisible();
  14 |     });
  15 |     await test.step('FAQ dapat dibuka', async () => {
  16 |       const faq = page.getByRole('button', { name: 'Siapa yang dapat mengikuti program?' });
  17 |       await faq.scrollIntoViewIfNeeded();
  18 |       await faq.click();
  19 |       await page.waitForTimeout(500);
  20 |       await expect(
  21 |         page.getByText('Program ditujukan bagi profesional kesehatan').first(),
  22 |       ).toBeVisible();
  23 |     });
  24 |   });
  25 | 
  26 |   test('menu Produk menampilkan dropdown', async ({ page }) => {
> 27 |     await page.goto('/');
     |                ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  28 |     await page.getByRole('button', { name: 'Produk' }).click();
  29 |     await expect(page.getByRole('menuitem').first()).toBeVisible();
  30 |   });
  31 | 
  32 |   test('widget Tanya Arjuna terbuka', async ({ page }) => {
  33 |     await page.goto('/');
  34 |     await page.getByRole('button', { name: 'Tanya Arjuna' }).click();
  35 |     await expect(page.getByRole('textbox').first()).toBeVisible();
  36 |   });
  37 | });
  38 | 
```