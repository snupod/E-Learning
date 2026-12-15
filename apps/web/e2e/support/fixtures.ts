import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

/** Akun uji (terdaftar di database lokal). */
export const AKUN: Record<string, string> = {
  student: 'uji-student@contoh.id',
  mentor: 'uji-mentor@contoh.id',
  admin: 'uji-admin@contoh.id',
};
export const SANDI = 'Test12345!';

/**
 * Login lewat UI — dipakai spec auth (menguji form login itu sendiri).
 * Gagal = error jelas dengan isi alert.
 */
export async function loginSebagai(page: Page, role: keyof typeof AKUN): Promise<void> {
  await page.goto('/login');
  await expect(page).toHaveURL(/login/);
  await page.getByRole('textbox', { name: 'Email' }).fill(AKUN[role]);
  await page.getByRole('textbox', { name: 'Password' }).fill(SANDI);
  await page.locator('form').getByRole('button', { name: 'Masuk' }).click();
  await page.waitForTimeout(1_500);
  if (/\/login/.test(page.url())) {
    const alert = await page
      .getByRole('alert')
      .allTextContents()
      .catch(() => [] as string[]);
    throw new Error(`Login ${role} gagal (masih di /login): ${alert.join(' | ') || 'tanpa pesan'}`);
  }
}

/**
 * Pastikan sesi aktif sebagai `role`:
 * - Project test sudah membawa storageState sesuai role (validasi cepat).
 * - Bila belum (mis. dijalankan lewat project lain), login UI sebagai fallback.
 */
export async function pastiLoginSebagai(page: Page, role: keyof typeof AKUN): Promise<void> {
  // Sesi di-inject via API login — page.request berbagi cookie-jar dengan
  // context browser, sehingga boot berikutnya me-restore role dengan benar.
  // (Login via UI dites terpisah di e2e/auth/login.spec.ts.)
  const res = await page.request.post('/api/auth/login', {
    data: { email: AKUN[role], password: SANDI },
  });
  expect(res.ok(), `Login fixture ${role} gagal: ${res.status()}`).toBe(true);
  const setCookie = res.headers()['set-cookie'];
  if (!setCookie) console.warn(`DEBUG: login ${role} TANPA set-cookie! status:`, res.status());
  const tujuan = role === 'mentor' ? '/mentor' : role === 'admin' ? '/admin' : '/belajar';
  await page.goto(tujuan);
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
}

/** Logout lewat UI bila sedang login. */
export async function logout(page: Page): Promise<void> {
  const tombol = page.getByRole('button', { name: 'Menu akun' });
  if ((await tombol.count()) === 1) {
    await tombol.click();
    await page.getByRole('menuitem', { name: 'Keluar' }).click();
    await page.waitForTimeout(1_200);
  }
}

/** ID unik per run untuk nama data uji. */
export const runId = () => Date.now().toString(36);

/* ===== Prasyarat via API proxy (/api) — cepat & idempotent ===== */

/**
 * Login via API proxy → Set-Cookie masuk ke cookie-jar context browser ini.
 * TANPA cache: setiap test = context baru, jadi cookie harus ditanam ulang.
 * Tahan 429 (rate limit) dengan menunggu.
 */
export async function apiLogin(page: Page, role: keyof typeof AKUN): Promise<string> {
  for (let percobaan = 0; percobaan < 4; percobaan++) {
    const res = await page.request.post('/api/auth/login', {
      data: { email: AKUN[role], password: SANDI },
    });
    if (res.ok()) {
      // Tanam cookie refresh EKSPLISIT ke context (Set-Cookie dari APIRequest
      // tidak selalu menempel ke cookie-jar browser di semua jalur).
      const setCookies = res
        .headersArray()
        .filter((h) => h.name.toLowerCase() === 'set-cookie')
        .map((h) => h.value);
      const cookies = setCookies
        .map((v) => {
          const bagian = v.split(';').map((x) => x.trim());
          const [nv, ...attrs] = bagian;
          const eq = nv.indexOf('=');
          const name = nv.slice(0, eq);
          const value = nv.slice(eq + 1);
          const pathAttr = attrs.find((a) => a.toLowerCase().startsWith('path='));
          return {
            name,
            value,
            domain: 'localhost',
            path: pathAttr ? pathAttr.slice(5) : '/',
          };
        })
        .filter((c) => c.name === 'lms_rt');
      if (cookies.length) await page.context().addCookies(cookies);
      return (await res.json()).accessToken as string;
    }
    if (res.status() === 429) {
      await new Promise((r) => setTimeout(r, 65_000));
      continue;
    }
    throw new Error(`Login API ${role} gagal: ${res.status()} ${await res.text()}`);
  }
  throw new Error(`Login API ${role} terus kena rate limit`);
}

export const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

/**
 * Pastikan ada kursus TERBIT (kategori → kursus → kurikulum + kuis →
 * thumbnail → submit → approve). Idempotent per judul.
 */
export async function pastikanKursusTerbit(
  page: Page,
  judul: string,
): Promise<{ id: string; slug: string; lectureId: string; quizLectureId: string }> {
  const admin = await apiLogin(page, 'admin');
  const mentor = await apiLogin(page, 'mentor');

  // kategori
  const kat = await page.request.get('/api/categories');
  const kats = (await kat.json()) as Array<{ id: string; name: string }>;
  let kategori = kats.find((k) => k.name === 'Medis');
  if (!kategori) {
    const res = await page.request.post('/api/admin/categories', {
      headers: authHeader(admin),
      data: { name: 'Medis' },
    });
    kategori = await res.json();
  }

  // kursus draf
  const list = await (
    await page.request.get('/api/mentor/courses', { headers: authHeader(mentor) })
  ).json();
  let kursus = (list.items ?? []).find((c: { title: string }) => c.title === judul);
  if (!kursus) {
    const res = await page.request.post('/api/mentor/courses', {
      headers: authHeader(mentor),
      data: {
        title: judul,
        categoryId: kategori.id,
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
    const body = await res.json();
    kursus = { ...body.course, id: body.course.id };
  }
  const kursusId = kursus.id as string;

  // kurikulum: artikel berkonten + kuis
  const detail = await (
    await page.request.get(`/api/mentor/courses/${kursusId}`, { headers: authHeader(mentor) })
  ).json();
  const curriculum = detail.curriculum ?? [];
  let section = curriculum.find((s: { title: string }) => s.title === 'Modul Uji');
  if (!section) {
    const res = await page.request.post(`/api/mentor/courses/${kursusId}/sections`, {
      headers: authHeader(mentor),
      data: { title: 'Modul Uji' },
    });
    section = await res.json();
  }
  const lectures = (section.lectures ?? []) as Array<{ id: string; type: string }>;
  let artikel = lectures.find((l) => l.type === 'article');
  if (!artikel) {
    const res = await page.request.post(`/api/mentor/courses/sections/${section.id}/lectures`, {
      headers: authHeader(mentor),
      data: {
        title: 'Materi Artikel Uji',
        type: 'article',
        contentBody: 'Konten materi artikel uji otomatis yang rinci dan jelas untuk validasi.',
      },
    });
    artikel = await res.json();
  }
  let kuis = lectures.find((l) => l.type === 'quiz');
  if (!kuis) {
    const res = await page.request.post(`/api/mentor/courses/sections/${section.id}/lectures`, {
      headers: authHeader(mentor),
      data: {
        title: 'Kuis Uji',
        type: 'article',
        contentBody: 'Pengantar kuis uji otomatis sebelum soal dimulai.',
      },
    });
    kuis = await res.json();
  }
  const cekKuis = await page.request.get(`/api/mentor/courses/lectures/${kuis.id}/quiz`, {
    headers: authHeader(mentor),
  });
  const quizAda = cekKuis.ok() && ((await cekKuis.json()).quiz?.questions?.length ?? 0) > 0;
  if (!quizAda) {
    await page.request.post(`/api/mentor/courses/lectures/${kuis.id}/quiz`, {
      headers: authHeader(mentor),
      data: {
        passScore: 70,
        maxAttempts: 3,
        questions: [
          { prompt: 'Ibu kota Jawa Barat?', options: ['Bandung', 'Surabaya'], answerIndex: 0 },
        ],
      },
    });
  }

  // status: terbit bila belum
  const status = detail.course?.status;
  if (status !== 'published') {
    if (status !== 'pending_review') {
      const presign = await page.request.post('/api/media/presign-upload', {
        headers: authHeader(mentor),
        data: { kind: 'thumbnail', filename: 'uji.png', contentType: 'image/png', size: 95 },
      });
      const { key, url } = (await presign.json()) as { key: string; url: string };
      const png =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      await page.request.fetch(url, {
        method: 'PUT',
        data: Buffer.from(png, 'base64'),
        headers: { 'Content-Type': 'image/png' },
      });
      await page.request.patch(`/api/mentor/courses/${kursusId}`, {
        headers: authHeader(mentor),
        data: { thumbnailKey: key },
      });
      await page.request.post(`/api/mentor/courses/${kursusId}/submit`, {
        headers: authHeader(mentor),
      });
    }
    await page.request.post(`/api/admin/courses/${kursusId}/approve`, {
      headers: authHeader(admin),
    });
  }

  return { id: kursusId, slug: kursus.slug, lectureId: artikel.id, quizLectureId: kuis.id };
}
