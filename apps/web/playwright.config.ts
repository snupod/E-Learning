import { defineConfig, devices } from '@playwright/test';

/**
 * Tes UI LMS — Playwright browser (headed, proses terlihat langkah demi langkah).
 * Jalankan:  npm -w apps/web run e2e            (semua modul)
 *            npm -w apps/web run e2e -- auth    (per fitur)
 * API otomatis dinyalakan bila belum berjalan (target bisa digeser via API_URL).
 *
 * Otentikasi: project "setup" login sekali per role → storageState .auth/<role>.json
 * → dipakai project chromium. Halaman publik & auth memakai state kosong.
 */
const apiUrl = process.env.API_URL ?? 'http://localhost:3000';
const webUrl = process.env.WEB_URL ?? 'http://localhost:5173';
const webPort = new URL(webUrl).port || 5173;
const headless = process.env.PLAYWRIGHT_HEADLESS === 'true';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 9_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: webUrl,
    headless,
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /support\/auth\.setup\.ts/,
      use: { headless },
    },
    {
      name: 'auth',
      testMatch: /e2e\/auth\//,
      use: { ...devices['Desktop Chrome'], storageState: undefined },
      dependencies: ['setup'],
    },
    {
      name: 'publik',
      testMatch: /e2e\/publik\//,
      use: { ...devices['Desktop Chrome'], storageState: '.auth/student.json' },
      dependencies: ['setup'],
    },
    {
      name: 'siswa',
      testMatch: /e2e\/siswa\//,
      use: { ...devices['Desktop Chrome'], storageState: '.auth/student.json' },
      dependencies: ['setup'],
    },
    {
      name: 'mentor',
      testMatch: /e2e\/mentor\//,
      use: { ...devices['Desktop Chrome'], storageState: '.auth/mentor.json' },
      dependencies: ['setup'],
    },
    {
      name: 'admin',
      testMatch: /e2e\/admin\//,
      use: { ...devices['Desktop Chrome'], storageState: '.auth/admin.json' },
      dependencies: ['setup'],
    },
  ],
  webServer: [
    {
      command: 'node ../../scripts/start-test-api.mjs',
      url: `${apiUrl}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `cd ../.. && npm -w apps/web run dev -- --port ${webPort}`,
      url: webUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { VITE_API_TARGET: apiUrl },
    },
  ],
});
