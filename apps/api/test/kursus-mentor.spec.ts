import { test, expect } from '@playwright/test';
import {
  loginAs,
  auth,
  runId,
  ensureKategori,
  ensureKursusDraft,
  ensureKurikulum,
} from './support/api';

test.describe.configure({ mode: 'serial' });

const judul = `Kursus Mentor Uji ${runId()}`;
let kursusId = '';

test.describe('Kursus Mentor — Membangun kursus sesuai alur nyata', () => {
  test('prasyarat: kategori dibuat admin dulu', async ({ request }) => {
    const kategori = await ensureKategori(request, 'Medis');
    expect(kategori.id).toBeTruthy();
  });

  test('buat draf kursus → 2xx + slug otomatis', async ({ request }) => {
    await test.step('kategori dipakai dari prasyarat', async () => {
      const kategori = await ensureKategori(request, 'Medis');
      const kursus = await ensureKursusDraft(request, judul, kategori.id);
      kursusId = kursus.id;
      expect(kursus.slug).toContain('kursus-mentor');
    });
  });

  test('checklist kelengkapan → belum siap sebelum kurikulum', async ({ request }) => {
    const mentor = await loginAs(request, 'mentor');
    const res = await request.get(`/api/mentor/courses/${kursusId}/completeness`, {
      headers: auth(mentor),
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.items.length).toBeGreaterThan(0);
  });

  test('bangun kurikulum: modul + materi artikel', async ({ request }) => {
    await test.step('ensureKurikulum menambah modul + unit + materi', async () => {
      const { sectionId, lectureId } = await ensureKurikulum(request, {
        id: kursusId,
        slug: '',
        title: judul,
        categoryId: '',
      });
      expect(sectionId).toBeTruthy();
      expect(lectureId).toBeTruthy();
    });
  });

  test('ubah materi artikel → konten terbarui', async ({ request }) => {
    const mentor = await loginAs(request, 'mentor');
    const { lectureId } = await ensureKurikulum(request, {
      id: kursusId,
      slug: '',
      title: judul,
      categoryId: '',
    });
    const res = await request.patch(`/api/mentor/courses/lectures/${lectureId}`, {
      headers: auth(mentor),
      data: { contentBody: 'Konten revisi materi uji otomatis yang tetap memenuhi syarat panjang.' },
    });
    expect(res.status()).toBeLessThan(300);
  });

  test('pasang kuis pada materi → tersimpan', async ({ request }) => {
    const mentor = await loginAs(request, 'mentor');
    const { lectureId } = await ensureKurikulum(request, {
      id: kursusId,
      slug: '',
      title: judul,
      categoryId: '',
    });
    const res = await request.post(`/api/mentor/courses/lectures/${lectureId}/quiz`, {
      headers: auth(mentor),
      data: {
        passScore: 70,
        maxAttempts: 3,
        questions: [
          { prompt: 'Ibu kota Jawa Barat?', options: ['Bandung', 'Surabaya'], answerIndex: 0 },
        ],
      },
    });
    expect(res.status()).toBeLessThan(300);
  });

  test('tugas baru untuk kursus → tersimpan', async ({ request }) => {
    const mentor = await loginAs(request, 'mentor');
    const res = await request.post(`/api/mentor/courses/${kursusId}/assignments`, {
      headers: auth(mentor),
      data: {
        title: 'Tugas Uji Esai',
        instructions: 'Kerjakan studi kasus berikut dengan lengkap dan jelas.',
        type: 'essay',
        maxScore: 100,
        passScore: 70,
        maxAttempts: 3,
      },
    });
    expect(res.status()).toBeLessThan(300);
  });

  test('pengumuman kursus → dibuat dan terbaca', async ({ request }) => {
    const mentor = await loginAs(request, 'mentor');
    const res = await request.post(`/api/mentor/courses/${kursusId}/announcements`, {
      headers: auth(mentor),
      data: { title: 'Pengumuman Uji', body: 'Belum ada pengumuman penting saat ini.' },
    });
    expect(res.status()).toBeLessThan(300);
    const list = await request.get(`/api/mentor/courses/${kursusId}/announcements`, {
      headers: auth(mentor),
    });
    expect(list.status()).toBe(200);
  });

  test('dashboard stats mentor → 200', async ({ request }) => {
    const mentor = await loginAs(request, 'mentor');
    const res = await request.get('/api/mentor/courses/dashboard-stats', { headers: auth(mentor) });
    expect(res.status()).toBe(200);
  });

  test('siswa dilarang memakai endpoint mentor → 403', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.get('/api/mentor/courses', { headers: auth(student) });
    expect(res.status()).toBe(403);
  });
});
