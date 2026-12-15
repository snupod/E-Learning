import { test, expect } from '@playwright/test';
import { loginAs, auth, runId, SANDI_UJI } from './support/api';

test.describe.configure({ mode: 'serial' });

test.describe('Pengguna — Manajemen (Admin)', () => {
  const emailUji = `uji-pengguna-${runId()}@contoh.id`;

  test('daftar pengguna → berisi akun uji', async ({ request }) => {
    await test.step('GET /users sebagai admin', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.get('/api/users', { headers: auth(admin) });
      expect(res.status()).toBe(200);
      const data = await res.json();
      expect(data.total).toBeGreaterThan(0);
    });
    await test.step('siswa dilarang melihat daftar pengguna → 403', async () => {
      const student = await loginAs(request, 'student');
      const res = await request.get('/api/users', { headers: auth(student) });
      expect(res.status()).toBe(403);
    });
  });

  test('buat pengguna baru → muncul di daftar', async ({ request }) => {
    await test.step('POST /users (admin membuat mentor baru)', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.post('/api/users', {
        headers: auth(admin),
        data: {
          name: 'Pengguna Uji',
          email: emailUji,
          password: SANDI_UJI,
          role: 'mentor',
        },
      });
      expect(res.status()).toBeLessThan(300);
    });
    await test.step('cari pengguna baru lewat filter q', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.get('/api/users', { headers: auth(admin), params: { q: emailUji } });
      const data = await res.json();
      expect(data.total).toBeGreaterThan(0);
    });
  });

  test('ubah peran pengguna → mentor jadi student', async ({ request }) => {
    await test.step('cari id lalu PATCH /users/:id', async () => {
      const admin = await loginAs(request, 'admin');
      const list = await (
        await request.get('/api/users', { headers: auth(admin), params: { q: emailUji } })
      ).json();
      const id = list.items[0].id as string;
      const res = await request.patch(`/api/users/${id}`, {
        headers: auth(admin),
        data: { role: 'student' },
      });
      expect(res.status()).toBeLessThan(300);
    });
  });

  test('ekspor data (admin) → 2xx', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const res = await request.get('/api/users/export', { headers: auth(admin) });
    expect(res.status()).toBe(200);
  });
});
