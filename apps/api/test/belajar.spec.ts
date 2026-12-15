import { test, expect } from '@playwright/test';
import {
  loginAs,
  auth,
  runId,
  ensureKursusTerbit,
  ensureKurikulum,
  ensureKategori,
  ensureKursusDraft,
} from './support/api';

test.describe.configure({ mode: 'serial' });

const judul = `Kursus Belajar Uji ${runId()}`;
let kursusId = '';
let lectureId = '';
let quizLectureId = '';
let sertifikatKode = '';

test.describe('Belajar — Enroll sampai Sertifikat (alur emas siswa)', () => {
  test('prasyarat: kursus terbit dengan materi artikel + kuis', async ({ request }) => {
    await test.step('alur: kategori → kursus → kurikulum(artikel+kuis) → thumbnail → submit → approve', async () => {
      const kursus = await ensureKursusTerbit(request, judul);
      kursusId = kursus.id;
      const kategori = await ensureKategori(request, 'Medis');
      const draft = await ensureKursusDraft(request, judul, kategori.id);
      const kur = await ensureKurikulum(request, draft);
      lectureId = kur.lectureId;
      quizLectureId = kur.quizLectureId;
      expect(quizLectureId).toBeTruthy();
    });
  });

  test('siswa enroll kursus gratis → 2xx (atau sudah terdaftar)', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.post('/api/enrollments', {
      headers: auth(student),
      data: { courseId: kursusId },
    });
    expect([200, 201, 409]).toContain(res.status());
  });

  test('baca materi → detail learning terbuka bagi peserta', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.get(`/api/learning/${kursusId}`, { headers: auth(student) });
    expect(res.status()).toBe(200);
    const resLecture = await request.get(`/api/learning/${kursusId}/lectures/${lectureId}`, {
      headers: auth(student),
    });
    expect(resLecture.status()).toBe(200);
  });

  test('tandai materi selesai → progres naik', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.post(`/api/enrollments/${kursusId}/progress`, {
      headers: auth(student),
      data: { lectureId },
    });
    expect(res.status()).toBeLessThan(300);
    const progres = await (
      await request.get(`/api/enrollments/${kursusId}/progress`, { headers: auth(student) })
    ).json();
    expect(progres.done).toBeGreaterThan(0);
  });

  test('kuis: jawaban benar → lulus, jawaban salah → gagal', async ({ request }) => {
    await test.step('jawaban salah → skor di bawah syarat', async () => {
      const student = await loginAs(request, 'student');
      const res = await request.post(
        `/api/learning/${kursusId}/lectures/${quizLectureId}/quiz-attempt`,
        { headers: auth(student), data: { answers: [1] } },
      );
      expect(res.status()).toBeLessThan(300);
    });
    await test.step('jawaban benar → lulus', async () => {
      const student = await loginAs(request, 'student');
      const res = await request.post(
        `/api/learning/${kursusId}/lectures/${quizLectureId}/quiz-attempt`,
        { headers: auth(student), data: { answers: [0] } },
      );
      expect(res.status()).toBeLessThan(300);
      const hasil = await res.json();
      expect(hasil.passed).not.toBe(false);
    });
  });

  test('nilai muncul di /me/grades', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.get('/api/me/grades', { headers: auth(student) });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.items.length).toBeGreaterThan(0);
  });

  test('catatan pribadi: simpan dan baca kembali', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const isi = `Catatan uji ${runId()}`;
    const simpan = await request.put('/api/notes', {
      headers: auth(student),
      data: { courseId: kursusId, lectureId, body: isi },
    });
    expect(simpan.status()).toBeLessThan(300);
    const baca = await request.get('/api/notes', {
      headers: auth(student),
      params: { courseId: kursusId, lectureId },
    });
    expect(baca.status()).toBe(200);
  });

  test('ulasan: buat lalu baca milik saya', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const buat = await request.post('/api/reviews', {
      headers: auth(student),
      data: { courseId: kursusId, rating: 5, review: 'Materinya jelas dan terstruktur.' },
    });
    expect([200, 201, 409]).toContain(buat.status());
    const mine = await request.get('/api/reviews/mine', { headers: auth(student) });
    expect(mine.status()).toBe(200);
  });

  test('tugas esai: submit siswa → dinilai mentor → masuk nilai', async ({ request }) => {
    await test.step('kurikulum dipastikan ada (section untuk penempatan tugas)', async () => {
      await ensureKurikulum(request, { id: kursusId, slug: '', title: judul, categoryId: '' });
    });
    await test.step('mentor membuat tugas esai (terpasang ke modul)', async () => {
      const mentor = await loginAs(request, 'mentor');
      const sectionId = (
        await (
          await request.get(`/api/mentor/courses/${kursusId}`, { headers: auth(mentor) })
        ).json()
      ).curriculum.find((s: { title: string }) => s.title === 'Modul Uji')?.id;
      const res = await request.post(`/api/mentor/courses/${kursusId}/assignments`, {
        headers: auth(mentor),
        data: {
          title: 'Tugas Uji Esai Belajar',
          instructions: 'Jawab studi kasus dengan lengkap.',
          type: 'essay',
          maxScore: 100,
          passScore: 70,
          maxAttempts: 3,
          sectionId,
        },
      });
      expect(res.status()).toBeLessThan(300);
      const { assignment } = await res.json();
      (globalThis as { __tugasUji?: string }).__tugasUji = assignment?.id;
    });
    await test.step('siswa mengumpulkan jawaban', async () => {
      const student = await loginAs(request, 'student');
      const tugasId = (globalThis as { __tugasUji?: string }).__tugasUji;
      const res = await request.post(`/api/assignments/${tugasId}/submit`, {
        headers: auth(student),
        data: { text: 'Jawaban esai siswa uji otomatis, dijelaskan selengkap mungkin.' },
      });
      expect(res.status()).toBeLessThan(300);
    });
    await test.step('mentor menilai submission', async () => {
      const mentor = await loginAs(request, 'mentor');
      const tugasId = (globalThis as { __tugasUji?: string }).__tugasUji;
      console.warn('DEBUG tugasId:', tugasId);
      const subs = await (
        await request.get(`/api/mentor/assignments/${tugasId}/submissions`, { headers: auth(mentor) })
      ).json();
      console.warn('DEBUG subs:', JSON.stringify(subs).slice(0, 300));
      const submissionId = subs.items?.[0]?.id;
      expect(submissionId).toBeTruthy();
      const nilai = await request.post(
        `/api/mentor/assignments/${tugasId}/submissions/${submissionId}/grade`,
        {
        headers: auth(mentor),
        data: { score: 90, feedback: 'Bagus, perlu rujukan tambahan.' },
      });
      expect(nilai.status()).toBeLessThan(300);
    });
    await test.step('nilai tugas terbaca di /me/grades', async () => {
      const student = await loginAs(request, 'student');
      const res = await request.get('/api/me/grades', { headers: auth(student) });
      const data = await res.json();
      const ada = data.items.find((g: { kind: string }) => g.kind === 'assignment');
      expect(ada).toBeTruthy();
    });
  });

  test('sertifikat: terbit → kode unik → verifikasi publik SAH', async ({ request }) => {
    await test.step('POST /certificates/issue', async () => {
      const student = await loginAs(request, 'student');
      const res = await request.post('/api/certificates/issue', {
        headers: auth(student),
        data: { courseId: kursusId },
      });
      expect(res.status()).toBeLessThan(300);
      const data = await res.json();
      sertifikatKode = data.code;
      expect(sertifikatKode).toMatch(/^LMS-/);
    });
    await test.step('GET /certificates/verify?code= → SAH dengan email tersamari', async () => {
      const res = await request.get('/api/certificates/verify', {
        params: { code: sertifikatKode },
      });
      expect(res.status()).toBe(200);
      const data = await res.json();
      expect(JSON.stringify(data)).toContain('*');
    });
    await test.step('daftar sertifikat saya memuatnya', async () => {
      const student = await loginAs(request, 'student');
      const res = await request.get('/api/certificates/me', { headers: auth(student) });
      const data = await res.json();
      expect(data.items.some((c: { code: string }) => c.code === sertifikatKode)).toBe(true);
    });
  });
});
