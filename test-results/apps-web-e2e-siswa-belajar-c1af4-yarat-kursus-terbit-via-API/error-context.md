# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/web/e2e/siswa/belajar.spec.ts >> Siswa — Belajar dari enroll sampai sertifikat (alur emas UI) >> prasyarat: kursus terbit via API
- Location: apps/web/e2e/siswa/belajar.spec.ts:13:3

# Error details

```
TypeError: apiRequestContext.post: Invalid URL
```

# Test source

```ts
  1   | import type { Page } from '@playwright/test';
  2   | import { expect } from '@playwright/test';
  3   | 
  4   | /** Akun uji (terdaftar di database lokal). */
  5   | export const AKUN: Record<string, string> = {
  6   |   student: 'uji-student@contoh.id',
  7   |   mentor: 'uji-mentor@contoh.id',
  8   |   admin: 'uji-admin@contoh.id',
  9   | };
  10  | export const SANDI = 'Test12345!';
  11  | 
  12  | /**
  13  |  * Login lewat UI — dipakai spec auth (menguji form login itu sendiri).
  14  |  * Gagal = error jelas dengan isi alert.
  15  |  */
  16  | export async function loginSebagai(page: Page, role: keyof typeof AKUN): Promise<void> {
  17  |   await page.goto('/login');
  18  |   await expect(page).toHaveURL(/login/);
  19  |   await page.getByRole('textbox', { name: 'Email' }).fill(AKUN[role]);
  20  |   await page.getByRole('textbox', { name: 'Password' }).fill(SANDI);
  21  |   await page.locator('form').getByRole('button', { name: 'Masuk' }).click();
  22  |   await page.waitForTimeout(1_500);
  23  |   if (/\/login/.test(page.url())) {
  24  |     const alert = await page.getByRole('alert').allTextContents().catch(() => [] as string[]);
  25  |     throw new Error(
  26  |       `Login ${role} gagal (masih di /login): ${alert.join(' | ') || 'tanpa pesan'}`,
  27  |     );
  28  |   }
  29  | }
  30  | 
  31  | /**
  32  |  * Pastikan sesi aktif sebagai `role`:
  33  |  * - Project test sudah membawa storageState sesuai role (validasi cepat).
  34  |  * - Bila belum (mis. dijalankan lewat project lain), login UI sebagai fallback.
  35  |  */
  36  | export async function pastiLoginSebagai(page: Page, role: keyof typeof AKUN): Promise<void> {
  37  |   // Mulai dari halaman publik agar tombol Menu akun tersedia bila sesi hidup.
  38  |   await page.goto('/');
  39  |   await page.waitForTimeout(900);
  40  |   const bukaMenu = async () => {
  41  |     const tombol = page.getByRole('button', { name: 'Menu akun' });
  42  |     if ((await tombol.count()) !== 1) return false;
  43  |     await tombol.click();
  44  |     await page.waitForTimeout(500);
  45  |     return true;
  46  |   };
  47  | 
  48  |   if (await bukaMenu()) {
  49  |     const menu = page.getByRole('menu');
  50  |     const emailCocok = (await menu.getByText(AKUN[role]).count()) > 0;
  51  |     await page.keyboard.press('Escape');
  52  |     if (emailCocok) return; // sesi sudah benar
  53  |     // sesi salah role → keluar lalu login UI
  54  |     await bukaMenu();
  55  |     await page.getByRole('menuitem', { name: 'Keluar' }).click();
  56  |     await page.waitForTimeout(1_200);
  57  |   }
  58  |   await loginSebagai(page, role);
  59  |   await page.waitForTimeout(500);
  60  | }
  61  | 
  62  | /** Logout lewat UI bila sedang login. */
  63  | export async function logout(page: Page): Promise<void> {
  64  |   const tombol = page.getByRole('button', { name: 'Menu akun' });
  65  |   if ((await tombol.count()) === 1) {
  66  |     await tombol.click();
  67  |     await page.getByRole('menuitem', { name: 'Keluar' }).click();
  68  |     await page.waitForTimeout(1_200);
  69  |   }
  70  | }
  71  | 
  72  | /** ID unik per run untuk nama data uji. */
  73  | export const runId = () => Date.now().toString(36);
  74  | 
  75  | /* ===== Prasyarat via API proxy (/api) — cepat & idempotent ===== */
  76  | 
  77  | const tokenCache = new Map<string, string>();
  78  | 
  79  | /** Login via API proxy → accessToken. */
  80  | export async function apiLogin(page: Page, role: keyof typeof AKUN): Promise<string> {
  81  |   const tercache = tokenCache.get(role);
  82  |   if (tercache) return tercache;
> 83  |   const res = await page.request.post('/api/auth/login', {
      |                                  ^ TypeError: apiRequestContext.post: Invalid URL
  84  |     data: { email: AKUN[role], password: SANDI },
  85  |   });
  86  |   const token = (await res.json()).accessToken as string;
  87  |   tokenCache.set(role, token);
  88  |   return token;
  89  | }
  90  | 
  91  | export const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });
  92  | 
  93  | /**
  94  |  * Pastikan ada kursus TERBIT (kategori → kursus → kurikulum + kuis →
  95  |  * thumbnail → submit → approve). Idempotent per judul.
  96  |  */
  97  | export async function pastikanKursusTerbit(
  98  |   page: Page,
  99  |   judul: string,
  100 | ): Promise<{ id: string; slug: string; lectureId: string; quizLectureId: string }> {
  101 |   const admin = await apiLogin(page, 'admin');
  102 |   const mentor = await apiLogin(page, 'mentor');
  103 | 
  104 |   // kategori
  105 |   const kat = await page.request.get('/api/categories');
  106 |   const kats = (await kat.json()) as Array<{ id: string; name: string }>;
  107 |   let kategori = kats.find((k) => k.name === 'Medis');
  108 |   if (!kategori) {
  109 |     const res = await page.request.post('/api/admin/categories', {
  110 |       headers: authHeader(admin),
  111 |       data: { name: 'Medis' },
  112 |     });
  113 |     kategori = await res.json();
  114 |   }
  115 | 
  116 |   // kursus draf
  117 |   const list = await (
  118 |     await page.request.get('/api/mentor/courses', { headers: authHeader(mentor) })
  119 |   ).json();
  120 |   let kursus = (list.items ?? []).find((c: { title: string }) => c.title === judul);
  121 |   if (!kursus) {
  122 |     const res = await page.request.post('/api/mentor/courses', {
  123 |       headers: authHeader(mentor),
  124 |       data: {
  125 |         title: judul,
  126 |         categoryId: kategori.id,
  127 |         summary: `Ringkasan ${judul}`,
  128 |         description:
  129 |           'Deskripsi kursus uji otomatis yang cukup panjang untuk memenuhi validasi minimum seratus karakter pada pembuatan kursus.',
  130 |         price: 0,
  131 |         difficulty: 'beginner',
  132 |         language: 'id',
  133 |         learnings: ['Poin belajar uji'],
  134 |         requirements: ['Tidak ada prasyarat'],
  135 |       },
  136 |     });
  137 |     const body = await res.json();
  138 |     kursus = { ...body.course, id: body.course.id };
  139 |   }
  140 |   const kursusId = kursus.id as string;
  141 | 
  142 |   // kurikulum: artikel berkonten + kuis
  143 |   const detail = await (
  144 |     await page.request.get(`/api/mentor/courses/${kursusId}`, { headers: authHeader(mentor) })
  145 |   ).json();
  146 |   const curriculum = detail.curriculum ?? [];
  147 |   let section = curriculum.find((s: { title: string }) => s.title === 'Modul Uji');
  148 |   if (!section) {
  149 |     const res = await page.request.post(`/api/mentor/courses/${kursusId}/sections`, {
  150 |       headers: authHeader(mentor),
  151 |       data: { title: 'Modul Uji' },
  152 |     });
  153 |     section = await res.json();
  154 |   }
  155 |   const lectures = (section.lectures ?? []) as Array<{ id: string; type: string }>;
  156 |   let artikel = lectures.find((l) => l.type === 'article');
  157 |   if (!artikel) {
  158 |     const res = await page.request.post(`/api/mentor/courses/sections/${section.id}/lectures`, {
  159 |       headers: authHeader(mentor),
  160 |       data: {
  161 |         title: 'Materi Artikel Uji',
  162 |         type: 'article',
  163 |         contentBody: 'Konten materi artikel uji otomatis yang rinci dan jelas untuk validasi.',
  164 |       },
  165 |     });
  166 |     artikel = await res.json();
  167 |   }
  168 |   let kuis = lectures.find((l) => l.type === 'quiz');
  169 |   if (!kuis) {
  170 |     const res = await page.request.post(`/api/mentor/courses/sections/${section.id}/lectures`, {
  171 |       headers: authHeader(mentor),
  172 |       data: {
  173 |         title: 'Kuis Uji',
  174 |         type: 'article',
  175 |         contentBody: 'Pengantar kuis uji otomatis sebelum soal dimulai.',
  176 |       },
  177 |     });
  178 |     kuis = await res.json();
  179 |   }
  180 |   const cekKuis = await page.request.get(`/api/mentor/courses/lectures/${kuis.id}/quiz`, {
  181 |     headers: authHeader(mentor),
  182 |   });
  183 |   const quizAda = cekKuis.ok() && ((await cekKuis.json()).quiz?.questions?.length ?? 0) > 0;
```