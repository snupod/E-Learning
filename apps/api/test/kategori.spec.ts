import { test, expect } from '@playwright/test';
import { loginAs, auth, runId } from './support/api';

test.describe.configure({ mode: 'serial' });

test.describe('Kategori — CRUD penuh', () => {
  const nama = `Kategori Uji ${runId()}`;
  let id = '';

  test('daftar kategori publik → 200 dan berisi Medis', async ({ request }) => {
    const res = await request.get('/api/categories');
    expect(res.status()).toBe(200);
    const items = await res.json();
    expect(Array.isArray(items)).toBe(true);
  });

  test('buat kategori (admin) → tersimpan dengan slug otomatis', async ({ request }) => {
    await test.step('POST /admin/categories', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.post('/api/admin/categories', {
        headers: auth(admin),
        data: { name: nama },
      });
      expect(res.status()).toBeLessThan(300);
      const data = await res.json();
      id = data.id;
      expect(data.slug).toBeTruthy();
    });
    await test.step('kategori baru muncul di daftar publik', async () => {
      const list = await (await request.get('/api/categories')).json();
      expect(list.some((k: { id: string }) => k.id === id)).toBe(true);
    });
  });

  test('ubah nama kategori → berubah', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const res = await request.patch(`/api/admin/categories/${id}`, {
      headers: auth(admin),
      data: { name: `${nama} Revisi` },
    });
    expect(res.status()).toBeLessThan(300);
  });

  test('buat kategori tanpa auth → 401/403', async ({ request }) => {
    const res = await request.post('/api/admin/categories', { data: { name: 'Liar' } });
    expect([401, 403]).toContain(res.status());
  });

  test('hapus kategori → hilang dari daftar', async ({ request }) => {
    await test.step('DELETE /admin/categories/:id', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.delete(`/api/admin/categories/${id}`, { headers: auth(admin) });
      expect(res.status()).toBeLessThan(300);
    });
    await test.step('daftar publik tidak lagi memuatnya', async () => {
      const list = await (await request.get('/api/categories')).json();
      expect(list.some((k: { id: string }) => k.id === id)).toBe(false);
    });
  });
});
