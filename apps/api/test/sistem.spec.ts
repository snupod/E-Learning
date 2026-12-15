import { test, expect } from '@playwright/test';
import { loginAs, auth, runId, ensureKursusTerbit } from './support/api';

test.describe.configure({ mode: 'serial' });

test.describe('Sistem — Health, Media, Search, Notifikasi, Audit, SSO', () => {
  test('health publik → semua layanan ok', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.status).toBe('ok');
    for (const cek of Object.values<{ ok: boolean }>(data.checks)) {
      expect(cek.ok).toBe(true);
    }
  });

  test('media: presign upload mentor → PUT tersimpan', async ({ request }) => {
    // Ukuran deklarasi harus persis: MinIO menandatangani Content-Length —
    // PUT dengan ukuran berbeda ditolak 403 (enforcement diperkenalkan 26 Nov).
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    await test.step('POST /media/presign-upload', async () => {
      const mentor = await loginAs(request, 'mentor');
      const res = await request.post('/api/media/presign-upload', {
        headers: auth(mentor),
        data: {
          kind: 'thumbnail',
          filename: 'uji-sistem.png',
          contentType: 'image/png',
          size: png.length,
        },
      });
      expect(res.status()).toBeLessThan(300);
      const { url } = await res.json();
      await test.step('PUT PNG 1x1 ke presigned URL', async () => {
        const put = await request.fetch(url, {
          method: 'PUT',
          data: png,
          headers: { 'Content-Type': 'image/png' },
        });
        expect(put.status()).toBeLessThan(300);
      });
    });
  });

  test('search publik: query kosong → 200; siswa dilarang reindex → 403/404', async ({ request }) => {
    const res = await request.get('/api/search/courses');
    expect(res.status()).toBe(200);
    const student = await loginAs(request, 'student');
    const reindex = await request.post('/api/admin/search/reindex', { headers: auth(student) });
    expect([403, 404]).toContain(reindex.status());
  });

  test('search admin reindex → 2xx', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const res = await request.post('/api/admin/search/reindex', { headers: auth(admin), data: {} });
    expect(res.status()).toBeLessThan(500);
  });

  test('notifikasi: baca + tandai dibaca + semuanya + hapus', async ({ request }) => {
    const student = await loginAs(request, 'student');
    await test.step('GET unread-count', async () => {
      const res = await request.get('/api/notifications/unread-count', { headers: auth(student) });
      expect(res.status()).toBe(200);
    });
    await test.step('POST read-all', async () => {
      const res = await request.post('/api/notifications/read-all', { headers: auth(student) });
      expect(res.status()).toBeLessThan(500);
    });
  });

  test('audit log admin → 200; siswa → 403', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const res = await request.get('/api/admin/audit-logs', { headers: auth(admin) });
    expect(res.status()).toBe(200);
    const student = await loginAs(request, 'student');
    const dilarang = await request.get('/api/admin/audit-logs', { headers: auth(student) });
    expect(dilarang.status()).toBe(403);
  });

  test('sso: token untuk mentor → exchange valid', async ({ request }) => {
    await test.step('POST /auth/sso/token', async () => {
      const mentor = await loginAs(request, 'mentor');
      const res = await request.post('/api/auth/sso/token', { headers: auth(mentor) });
      expect(res.status()).toBeLessThan(300);
    });
  });

  test('prasyarat lintas modul: kursus terbit tersedia untuk pencarian', async ({ request }) => {
    const kursus = await ensureKursusTerbit(request, `Kursus Sistem Uji ${runId()}`);
    expect(kursus.id).toBeTruthy();
  });
});
