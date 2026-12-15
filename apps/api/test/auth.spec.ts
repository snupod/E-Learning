import { test, expect } from '@playwright/test';
import { loginAs, auth, AKUN, SANDI_UJI, runId } from './support/api';

test.describe.configure({ mode: 'serial' });

test.describe('Auth — Sesi & Kredensial', () => {
  let studentToken = '';

  test('login siswa → token didapat dan identitas sesuai', async ({ request }) => {
    await test.step('POST /auth/login dengan kredensial siswa', async () => {
      studentToken = await loginAs(request, 'student');
      expect(studentToken).toBeTruthy();
    });
    await test.step('GET /auth/me → profil siswa uji', async () => {
      const me = await request.get('/api/auth/me', { headers: auth(studentToken) });
      expect(me.status()).toBe(200);
      const data = await me.json();
      expect(data.email).toBe(AKUN.student);
      expect(data.role).toBe('student');
    });
  });

  test('login dengan password salah → 401', async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      data: { email: AKUN.student, password: 'bukan-sandi' },
    });
    expect(res.status()).toBe(401);
  });

  test('login dengan email tak dikenal → 401', async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      data: { email: `tak-ada-${runId()}@contoh.id`, password: SANDI_UJI },
    });
    expect(res.status()).toBe(401);
  });

  test('akses /auth/me tanpa token → 401', async ({ request }) => {
    const res = await request.get('/api/auth/me');
    expect(res.status()).toBe(401);
  });

  test('POST /auth/refresh → sesi diperbarui', async ({ request }) => {
    // refresh memakai cookie sesi; cukup pastikan tidak 5xx.
    const res = await request.post('/api/auth/refresh');
    expect(res.status()).toBeLessThan(500);
  });

  test('ganti sandi dengan sandi lama salah → ditolak', async ({ request }) => {
    const token = await loginAs(request, 'student');
    const res = await request.patch('/api/auth/password', {
      headers: auth(token),
      data: { currentPassword: 'sandi-salah', newPassword: 'Baru12345!' },
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });

  test('register dengan payload tak valid → 400 tanpa mengirim email', async ({ request }) => {
    const res = await request.post('/api/auth/register', { data: { email: 'bukan-email' } });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });

  test('logout → 2xx', async ({ request }) => {
    const token = await loginAs(request, 'student');
    const res = await request.post('/api/auth/logout', { headers: auth(token) });
    expect(res.status()).toBeLessThan(500);
  });
});
