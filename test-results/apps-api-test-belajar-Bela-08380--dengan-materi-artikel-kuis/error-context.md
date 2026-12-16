# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apps/api/test/belajar.spec.ts >> Belajar — Enroll sampai Sertifikat (alur emas siswa) >> prasyarat: kursus terbit dengan materi artikel + kuis
- Location: apps/api/test/belajar.spec.ts:21:3

# Error details

```
TypeError: apiRequestContext.post: Invalid URL
```

# Test source

```ts
  1   | import type { APIRequestContext } from '@playwright/test';
  2   | 
  3   | /**
  4   |  * Helper bersama untuk seluruh tes backend.
  5   |  * Semua helper `ensure*` idempotent: cek dulu → buat bila belum ada,
  6   |  * sehingga setiap file test bisa jalan sendirian maupun sekaligus.
  7   |  */
  8   | 
  9   | export const API_URL = process.env.API_URL ?? 'http://localhost:3000';
  10  | export const SANDI_UJI = 'Test12345!';
  11  | 
  12  | export const AKUN: Record<'student' | 'mentor' | 'admin', string> = {
  13  |   student: 'uji-student@contoh.id',
  14  |   mentor: 'uji-mentor@contoh.id',
  15  |   admin: 'uji-admin@contoh.id',
  16  | };
  17  | 
  18  | export type Role = keyof typeof AKUN;
  19  | 
  20  | const tokenCache = new Map<Role, string>();
  21  | 
  22  | /** Login dan simpan token di cache untuk satu kali run. Tahan 429 (rate limit). */
  23  | export async function loginAs(request: APIRequestContext, role: Role): Promise<string> {
  24  |   const tercache = tokenCache.get(role);
  25  |   if (tercache) return tercache;
  26  |   for (let percobaan = 0; percobaan < 5; percobaan++) {
> 27  |     const res = await request.post('/api/auth/login', {
      |                               ^ TypeError: apiRequestContext.post: Invalid URL
  28  |       data: { email: AKUN[role], password: SANDI_UJI },
  29  |     });
  30  |     if (res.ok()) {
  31  |       const token = (await res.json()).accessToken as string;
  32  |       tokenCache.set(role, token);
  33  |       return token;
  34  |     }
  35  |     if (res.status() === 429) {
  36  |       // Kuota throttle habis — tunggu jendela berikutnya (ttl 60 detik).
  37  |       await new Promise((r) => setTimeout(r, 65_000));
  38  |       continue;
  39  |     }
  40  |     throw new Error(`Login ${role} gagal: ${res.status()} ${await res.text()}`);
  41  |   }
  42  |   throw new Error(`Login ${role} terus kena rate limit`);
  43  | }
  44  | 
  45  | export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  46  | 
  47  | /** ID unik per run agar test bisa jalan berulang tanpa tabrakan data. */
  48  | export const runId = () => Date.now().toString(36);
  49  | 
  50  | /** Pastikan kategori ada (buat bila belum) → { id, slug }. */
  51  | export async function ensureKategori(
  52  |   request: APIRequestContext,
  53  |   nama: string,
  54  | ): Promise<{ id: string; slug: string }> {
  55  |   const admin = await loginAs(request, 'admin');
  56  |   const list = await request.get('/api/categories');
  57  |   const items = (await list.json()) as Array<{ id: string; name: string; slug: string }>;
  58  |   const ada = items.find((k) => k.name === nama);
  59  |   if (ada) return ada;
  60  |   const res = await request.post('/api/admin/categories', {
  61  |     headers: auth(admin),
  62  |     data: { name: nama },
  63  |   });
  64  |   if (!res.ok()) throw new Error(`Buat kategori gagal: ${res.status()} ${await res.text()}`);
  65  |   return (await res.json()) as { id: string; slug: string };
  66  | }
  67  | 
  68  | export interface KursusUji {
  69  |   id: string;
  70  |   slug: string;
  71  |   title: string;
  72  |   categoryId: string;
  73  | }
  74  | 
  75  | /** Pastikan ada kursus draf milik mentor uji dengan judul persis. */
  76  | export async function ensureKursusDraft(
  77  |   request: APIRequestContext,
  78  |   judul: string,
  79  |   kategoriId: string,
  80  | ): Promise<KursusUji> {
  81  |   const mentor = await loginAs(request, 'mentor');
  82  |   const list = await request.get('/api/mentor/courses', { headers: auth(mentor) });
  83  |   const items = (await list.json())?.items ?? [];
  84  |   const ada = items.find((c: { title: string }) => c.title === judul);
  85  |   if (ada) {
  86  |     return { id: ada.id, slug: ada.slug, title: ada.title, categoryId: kategoriId };
  87  |   }
  88  |   const res = await request.post('/api/mentor/courses', {
  89  |     headers: auth(mentor),
  90  |     data: {
  91  |       title: judul,
  92  |       categoryId: kategoriId,
  93  |       summary: `Ringkasan ${judul}`,
  94  |       description:
  95  |         'Deskripsi kursus uji otomatis yang cukup panjang untuk memenuhi validasi minimum seratus karakter pada pembuatan kursus.',
  96  |       price: 0,
  97  |       difficulty: 'beginner',
  98  |       language: 'id',
  99  |       learnings: ['Poin belajar uji'],
  100 |       requirements: ['Tidak ada prasyarat'],
  101 |     },
  102 |   });
  103 |   if (!res.ok()) throw new Error(`Buat kursus gagal: ${res.status()} ${await res.text()}`);
  104 |   const { course } = (await res.json()) as { course: { id: string; slug: string } };
  105 |   return { id: course.id, slug: course.slug, title: judul, categoryId: kategoriId };
  106 | }
  107 | 
  108 | /** Pastikan kurikulum minimum: 1 modul + 1 unit + 1 materi artikel berkonten. */
  109 | export async function ensureKurikulum(
  110 |   request: APIRequestContext,
  111 |   kursus: KursusUji,
  112 | ): Promise<{ sectionId: string; lectureId: string; quizLectureId: string }> {
  113 |   const mentor = await loginAs(request, 'mentor');
  114 |   const detail = (await (
  115 |     await request.get(`/api/mentor/courses/${kursus.id}`, { headers: auth(mentor) })
  116 |   ).json()) as {
  117 |     curriculum?: Array<{
  118 |       id: string;
  119 |       title: string;
  120 |       lectures?: Array<{ id: string; type: string }>;
  121 |       subsections?: Array<{ lectures?: Array<{ id: string; type: string }> }>;
  122 |     }>;
  123 |   };
  124 |   const sections = detail.curriculum ?? [];
  125 |   let section = sections.find((s) => s.title === 'Modul Uji');
  126 |   if (!section) {
  127 |     const res = await request.post(`/api/mentor/courses/${kursus.id}/sections`, {
```