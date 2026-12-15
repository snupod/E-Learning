import { defineConfig } from '@playwright/test';

/**
 * Tes backend LMS — Playwright APIRequestContext (tanpa browser).
 * Jalankan:  npm -w apps/api run test            (semua modul)
 *            npm -w apps/api run test -- auth    (per fitur)
 */
const apiUrl = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: './test',
  testIgnore: '**/unit/**',
  timeout: 60_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: apiUrl,
  },
  webServer: {
    command: 'node ../../scripts/start-test-api.mjs',
    url: `${apiUrl}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
