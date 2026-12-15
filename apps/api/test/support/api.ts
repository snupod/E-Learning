import type { APIRequestContext } from '@playwright/test';

/**
 * Helper bersama untuk seluruh tes backend.
 * Semua helper `ensure*` idempotent: cek dulu → buat bila belum ada,
 * sehingga setiap file test bisa jalan sendirian maupun sekaligus.
 */

export const API_URL = process.env.API_URL ?? 'http://localhost:3000';
export const SANDI_UJI = 'Test12345!';

export const AKUN: Record<'student' | 'mentor' | 'admin', string> = {
  student: 'uji-student@contoh.id',
  mentor: 'uji-mentor@contoh.id',
  admin: 'uji-admin@contoh.id',
};

export type Role = keyof typeof AKUN;

const tokenCache = new Map<Role, string>();

/** Login dan simpan token di cache untuk satu kali run. Tahan 429 (rate limit). */
export async function loginAs(request: APIRequestContext, role: Role): Promise<string> {
  const tercache = tokenCache.get(role);
  if (tercache) return tercache;
  for (let percobaan = 0; percobaan < 5; percobaan++) {
    const res = await request.post('/api/auth/login', {
      data: { email: AKUN[role], password: SANDI_UJI },
    });
    if (res.ok()) {
      const token = (await res.json()).accessToken as string;
      tokenCache.set(role, token);
      return token;
    }
    if (res.status() === 429) {
      // Kuota throttle habis — tunggu jendela berikutnya (ttl 60 detik).
      await new Promise((r) => setTimeout(r, 65_000));
      continue;
    }
    throw new Error(`Login ${role} gagal: ${res.status()} ${await res.text()}`);
  }
  throw new Error(`Login ${role} terus kena rate limit`);
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** ID unik per run agar test bisa jalan berulang tanpa tabrakan data. */
export const runId = () => Date.now().toString(36);

/** Pastikan kategori ada (buat bila belum) → { id, slug }. */
export async function ensureKategori(
  request: APIRequestContext,
  nama: string,
): Promise<{ id: string; slug: string }> {
  const admin = await loginAs(request, 'admin');
  const list = await request.get('/api/categories');
  const items = (await list.json()) as Array<{ id: string; name: string; slug: string }>;
  const ada = items.find((k) => k.name === nama);
  if (ada) return ada;
  const res = await request.post('/api/admin/categories', {
    headers: auth(admin),
    data: { name: nama },
  });
  if (!res.ok()) throw new Error(`Buat kategori gagal: ${res.status()} ${await res.text()}`);
  return (await res.json()) as { id: string; slug: string };
}

export interface KursusUji {
  id: string;
  slug: string;
  title: string;
  categoryId: string;
}

/** Pastikan ada kursus draf milik mentor uji dengan judul persis. */
export async function ensureKursusDraft(
  request: APIRequestContext,
  judul: string,
  kategoriId: string,
): Promise<KursusUji> {
  const mentor = await loginAs(request, 'mentor');
  const list = await request.get('/api/mentor/courses', { headers: auth(mentor) });
  const items = (await list.json())?.items ?? [];
  const ada = items.find((c: { title: string }) => c.title === judul);
  if (ada) {
    return { id: ada.id, slug: ada.slug, title: ada.title, categoryId: kategoriId };
  }
  const res = await request.post('/api/mentor/courses', {
    headers: auth(mentor),
    data: {
      title: judul,
      categoryId: kategoriId,
      summary: `Ringkasan ${judul}`,
      description:
        'Deskripsi kursus uji otomatis yang cukup panjang untuk memenuhi validasi minimum seratus karakter pada pembuatan kursus.',
      price: 0,
      difficulty: 'beginner',
      language: 'id',
      learnings: ['Poin belajar uji'],
      requirements: ['Tidak ada prasyarat'],
    },
  });
  if (!res.ok()) throw new Error(`Buat kursus gagal: ${res.status()} ${await res.text()}`);
  const { course } = (await res.json()) as { course: { id: string; slug: string } };
  return { id: course.id, slug: course.slug, title: judul, categoryId: kategoriId };
}

/** Pastikan kurikulum minimum: 1 modul + 1 unit + 1 materi artikel berkonten. */
export async function ensureKurikulum(
  request: APIRequestContext,
  kursus: KursusUji,
): Promise<{ sectionId: string; lectureId: string; quizLectureId: string }> {
  const mentor = await loginAs(request, 'mentor');
  const detail = (await (
    await request.get(`/api/mentor/courses/${kursus.id}`, { headers: auth(mentor) })
  ).json()) as {
    curriculum?: Array<{
      id: string;
      title: string;
      lectures?: Array<{ id: string; type: string }>;
      subsections?: Array<{ lectures?: Array<{ id: string; type: string }> }>;
    }>;
  };
  const sections = detail.curriculum ?? [];
  let section = sections.find((s) => s.title === 'Modul Uji');
  if (!section) {
    const res = await request.post(`/api/mentor/courses/${kursus.id}/sections`, {
      headers: auth(mentor),
      data: { title: 'Modul Uji' },
    });
    section = { ...(await res.json()), lectures: [] };
  }
  const semuaLecture = [
    ...(section.lectures ?? []),
    ...(section.subsections?.flatMap((u) => u.lectures ?? []) ?? []),
  ];
  const quizSoal = {
    passScore: 70,
    maxAttempts: 3,
    questions: [
      { prompt: 'Ibu kota Jawa Barat?', options: ['Bandung', 'Surabaya'], answerIndex: 0 },
    ],
  };

  // 1) Materi artikel berkonten (sumber hasContent).
  let artikel = semuaLecture.find((l) => l.type === 'article');
  if (!artikel) {
    const res = await request.post(`/api/mentor/courses/sections/${section.id}/lectures`, {
      headers: auth(mentor),
      data: {
        title: 'Materi Artikel Uji',
        type: 'article',
        contentBody:
          'Konten materi artikel uji otomatis. Menjelaskan langkah belajar dengan rinci dan jelas untuk memenuhi validasi.',
      },
    });
    if (!res.ok()) throw new Error(`Buat materi gagal: ${res.status()} ${await res.text()}`);
    artikel = await res.json();
  }

  // 2) Materi kuis terpisah (setQuizData mengubah tipe materi jadi 'quiz').
  let kuis = semuaLecture.find((l) => l.type === 'quiz');
  if (!kuis) {
    const res = await request.post(`/api/mentor/courses/sections/${section.id}/lectures`, {
      headers: auth(mentor),
      data: {
        title: 'Kuis Uji',
        type: 'article',
        contentBody: 'Pengantar kuis uji otomatis sebelum soal dimulai.',
      },
    });
    if (!res.ok()) throw new Error(`Buat materi kuis gagal: ${res.status()} ${await res.text()}`);
    kuis = await res.json();
  }
  {
    // Pastikan DATA kuis benar-benar terpasang (type quiz tanpa data = tetap gagal).
    const cek = await request.get(`/api/mentor/courses/lectures/${kuis.id}/quiz`, {
      headers: auth(mentor),
    });
    const adaSoal = cek.ok() && ((await cek.json()).quiz?.questions?.length ?? 0) > 0;
    if (!adaSoal) {
      const pasang = await request.post(`/api/mentor/courses/lectures/${kuis.id}/quiz`, {
        headers: auth(mentor),
        data: quizSoal,
      });
      if (!pasang.ok())
        throw new Error(`Pasang kuis gagal: ${pasang.status()} ${await pasang.text()}`);
    }
  }

  return { sectionId: section.id, lectureId: artikel.id, quizLectureId: kuis.id };
}

/**
 * Pastikan kursus PENDING REVIEW: kurikulum + thumbnail (unggah nyata via
 * presign → PUT MinIO, PNG 1x1) + submit. Dipakai tes approve maupun reject.
 */
export async function ensureKursusPending(
  request: APIRequestContext,
  judul: string,
): Promise<KursusUji> {
  const mentor = await loginAs(request, 'mentor');
  const kategori = await ensureKategori(request, 'Medis');
  const kursus = await ensureKursusDraft(request, judul, kategori.id);
  await ensureKurikulum(request, kursus);

  const detail = (await (
    await request.get(`/api/mentor/courses/${kursus.id}`, { headers: auth(mentor) })
  ).json()) as { course?: { status?: string }; status?: string };
  const status = detail.course?.status ?? detail.status;
  if (status === 'published' || status === 'pending_review') return kursus;

  // thumbnail: presign → PUT PNG 1x1 → PATCH
  const presign = await request.post('/api/media/presign-upload', {
    headers: auth(mentor),
    data: { kind: 'thumbnail', filename: 'uji.png', contentType: 'image/png', size: 95 },
  });
  const { key, url } = (await presign.json()) as { key: string; url: string };
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  await request.fetch(url, { method: 'PUT', data: png, headers: { 'Content-Type': 'image/png' } });
  await request.patch(`/api/mentor/courses/${kursus.id}`, {
    headers: auth(mentor),
    data: { thumbnailKey: key },
  });

  const submit = await request.post(`/api/mentor/courses/${kursus.id}/submit`, {
    headers: auth(mentor),
  });
  if (!submit.ok()) throw new Error(`Submit gagal: ${submit.status()} ${await submit.text()}`);
  return kursus;
}

/** Pastikan kursus TERBIT: pending review lalu approve oleh admin (hanya bila belum). */
export async function ensureKursusTerbit(
  request: APIRequestContext,
  judul: string,
): Promise<KursusUji> {
  const admin = await loginAs(request, 'admin');
  const mentor = await loginAs(request, 'mentor');
  const kursus = await ensureKursusPending(request, judul);
  const detail = (await (
    await request.get(`/api/mentor/courses/${kursus.id}`, { headers: auth(mentor) })
  ).json()) as { course?: { status?: string }; status?: string };
  const status = detail.course?.status ?? detail.status;
  if (status === 'published') return kursus;
  const approve = await request.post(`/api/admin/courses/${kursus.id}/approve`, {
    headers: auth(admin),
  });
  if (!approve.ok()) throw new Error(`Approve gagal: ${approve.status()} ${await approve.text()}`);
  return kursus;
}
