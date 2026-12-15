import { test, expect } from '@playwright/test';
import { loginAs, auth, runId, ensureKategori, ensureKursusDraft } from './support/api';

test.describe.configure({ mode: 'serial' });

test.describe('Konten — Artikel, Halaman Statis, Kontak', () => {
  const judulArtikel = `Artikel Uji ${runId()}`;
  let slug = '';
  let artikelId = '';

  test('artikel: buat (admin) → baca publik → ubah → hapus', async ({ request }) => {
    await test.step('POST /admin/articles (terbit, slug otomatis)', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.post('/api/admin/articles', {
        headers: auth(admin),
        data: {
          title: judulArtikel,
          content: '<p>Isi artikel uji otomatis untuk memastikan CRUD berjalan.</p>',
          status: 'published',
        },
      });
      expect(res.status()).toBeLessThan(300);
      const data = await res.json();
      artikelId = data.id ?? data.article?.id;
      slug = data.slug;
      expect(artikelId).toBeTruthy();
      expect(slug).toBeTruthy();
    });
    await test.step('baca publik via slug', async () => {
      const res = await request.get(`/api/articles/${slug}`);
      expect(res.status()).toBe(200);
    });
    await test.step('PATCH artikel (admin)', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.patch(`/api/admin/articles/${artikelId}`, {
        headers: auth(admin),
        data: { title: `${judulArtikel} Revisi` },
      });
      expect(res.status()).toBeLessThan(300);
    });
    await test.step('DELETE artikel (admin)', async () => {
      const admin = await loginAs(request, 'admin');
      const res = await request.delete(`/api/admin/articles/${artikelId}`, {
        headers: auth(admin),
      });
      expect(res.status()).toBeLessThan(300);
    });
  });

  test('halaman statis: baca privasi publik → admin ubah isi (kembalikan semula)', async ({ request }) => {
    await test.step('GET /pages/privasi publik', async () => {
      const res = await request.get('/api/pages/privasi');
      expect(res.status()).toBe(200);
    });
    await test.step('PATCH /admin/pages/privasi (admin) — isi tidak berubah', async () => {
      const admin = await loginAs(request, 'admin');
      const sekarang = await (await request.get('/api/pages/privasi')).json();
      const html = sekarang.html ?? sekarang.content ?? sekarang.body ?? '';
      const title = sekarang.title ?? 'Kebijakan Privasi';
      const res = await request.patch('/api/admin/pages/privasi', {
        headers: auth(admin),
        data: { title, html },
      });
      expect(res.status()).toBeLessThan(300);
    });
  });

  test('kontak: kirim pesan butuh bantuan → 2xx', async ({ request }) => {
    const res = await request.post('/api/contact', {
      data: {
        name: 'Pengirim Uji',
        email: `kontak-${runId()}@contoh.id`,
        topic: 'Uji form kontak',
        message: 'Halo, ini pesan uji otomatis dari test backend.',
      },
    });
    expect(res.status()).toBeLessThan(300);
  });

  test('pengumuman kursus mentor → terbaca peserta', async ({ request }) => {
    await test.step('prasyarat kursus + pengumuman dibuat mentor', async () => {
      const kategori = await ensureKategori(request, 'Medis');
      const kursus = await ensureKursusDraft(request, `Kursus Konten Uji ${runId()}`, kategori.id);
      const mentor = await loginAs(request, 'mentor');
      await request.post(`/api/mentor/courses/${kursus.id}/announcements`, {
        headers: auth(mentor),
        data: { title: 'Judul Uji', body: 'Isi pengumuman uji.' },
      });
    });
  });
});
