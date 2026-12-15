import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const course = {
  id: '1',
  title: 'Pelatihan Keselamatan Pasien',
  summary: 'Belajar keselamatan pasien secara bertahap.',
  slug: 'pelatihan-keselamatan',
  price: 0,
  currency: 'IDR',
  status: 'published',
  studentsCount: 12,
  isFree: true,
  mentorName: 'Mentor Uji',
  categoryName: 'Medis',
  hasThumbnail: false,
  createdAt: '2026-11-25T00:00:00Z',
  highlight: { title: ['\uE000Pelatihan\uE001 Keselamatan Pasien'] },
};
try {
  await mkdir('.tmp/ui-optimizations', { recursive: true });
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/categories')
      return route.fulfill({ json: [{ id: 'medis', name: 'Medis' }] });
    if (url.pathname === '/api/search/courses')
      return route.fulfill({
        json: {
          items: [course],
          total: 1,
          page: 1,
          limit: 12,
          facets: { categories: [{ id: 'medis', count: 1 }], free: 1 },
        },
      });
    return route.fulfill({ status: 401, json: { message: 'Unauthorized' } });
  });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:5173/courses?q=pelatihan');
    await page.locator('mark').waitFor();
    if ((await page.locator('mark').innerText()) !== 'Pelatihan')
      throw new Error('Highlight gagal');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (overflow) throw new Error(`Overflow pada ${width}px`);
    await page.screenshot({ path: `.tmp/ui-optimizations/catalog-${width}.png`, fullPage: true });
  }
  const input = page.getByPlaceholder(/Cari judul/);
  await input.fill('keselamatan');
  await input.press('Enter');
  await page.waitForURL('**/courses?q=keselamatan');
  await page.goBack();
  await expect(input).toHaveValue('pelatihan');
  await page.route('**/api/search/courses**', (route) =>
    route.fulfill({ status: 503, json: { message: 'offline' } }),
  );
  await page.goto('http://127.0.0.1:5173/courses?q=offline');
  await page.getByRole('button', { name: 'Coba lagi', exact: true }).waitFor();
  await page.unroute('**/api/**');
  await page.unroute('**/api/search/courses**');
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/refresh')
      return route.fulfill({
        json: {
          accessToken: 'mock-access-token',
          user: {
            id: 'mentor-ui',
            name: 'Mentor Uji',
            email: 'mentor@example.test',
            role: 'mentor',
            isActive: true,
          },
        },
      });
    if (path.endsWith('/earnings.csv'))
      return route.fulfill({
        contentType: 'text/csv',
        body: 'order_id,settled_at,gross,fee,net\r\n',
      });
    return route.fulfill({
      json: {
        items: [],
        total: 0,
        count: 0,
        students: 0,
        coursesPublished: 0,
        coursesTotal: 0,
        avgRating: 0,
      },
    });
  });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:5173/mentor');
    const button = page.getByRole('button', { name: 'Unduh pendapatan (CSV)' });
    await button.waitFor();
    await page.screenshot({ path: `.tmp/ui-optimizations/mentor-${width}.png`, fullPage: true });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      throw new Error('Mentor overflow');
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Unduh pendapatan (CSV)' }).click(),
  ]);
  if (download.suggestedFilename() !== 'pendapatan.csv') throw new Error('CSV download gagal');
  console.log(
    'UI lulus: desktop/mobile, highlight, facet, Enter, navigasi Back, dan pemulihan error.',
  );
} finally {
  await browser.close();
}
