import { test, expect } from '@playwright/test';
import { loginAs, auth, runId, ensureKursusPending } from './support/api';

test.describe.configure({ mode: 'serial' });

const judul = `Kursus Admin Uji ${runId()}`;
let kursusId = '';

test.describe('Kursus Admin — Review & Kurasi', () => {
  test('prasyarat: draf → kurikulum → pending review', async ({ request }) => {
    await test.step('mengikuti alur nyata: kategori → kursus → kurikulum → thumbnail → submit', async () => {
      const kursus = await ensureKursusPending(request, judul);
      kursusId = kursus.id;
      expect(kursusId).toBeTruthy();
    });
  });

  test('approve → kursus terbit', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const res = await request.post(`/api/admin/courses/${kursusId}/approve`, {
      headers: auth(admin),
    });
    expect(res.status()).toBeLessThan(300);
  });

  test('daftar kursus admin → memuat kursus terbit', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const res = await request.get('/api/admin/courses', { headers: auth(admin) });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.items.length).toBeGreaterThan(0);
  });

  test('siswa dilarang membuka panel admin → 403', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.get('/api/admin/courses', { headers: auth(student) });
    expect(res.status()).toBe(403);
  });

  test('set/unset kursus unggulan → 2xx', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const set = await request.post(`/api/admin/courses/${kursusId}/featured`, {
      headers: auth(admin),
      data: { featured: true },
    });
    expect(set.status()).toBeLessThan(300);
    const unset = await request.post(`/api/admin/courses/${kursusId}/featured`, {
      headers: auth(admin),
      data: { featured: false },
    });
    expect(unset.status()).toBeLessThan(300);
  });

  test('reject kursus pending lain → status ditolak', async ({ request }) => {
    await test.step('siapkan kursus pending kedua', async () => {
      const judul2 = `Kursus Reject Uji ${runId()}`;
      await ensureKursusPending(request, judul2);
      const mentor = await loginAs(request, 'mentor');
      const list = await (
        await request.get('/api/mentor/courses', { headers: auth(mentor) })
      ).json();
      const target = list.items.find((c: { title: string }) => c.title === judul2);
      await test.step('POST /admin/courses/:id/reject', async () => {
        const admin = await loginAs(request, 'admin');
        const res = await request.post(`/api/admin/courses/${target.id}/reject`, {
          headers: auth(admin),
          data: { note: 'Ditolak oleh test otomatis' },
        });
        expect(res.status()).toBeLessThan(300);
      });
    });
  });
});
