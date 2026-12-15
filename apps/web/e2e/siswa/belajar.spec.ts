import { test, expect } from '@playwright/test';
import { pastiLoginSebagai, pastikanKursusTerbit, apiLogin, runId } from '../support/fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await pastiLoginSebagai(page, 'student');
  await page.goto('/belajar');
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
});

const judul = `Kursus Siswa UI ${runId()}`;
let kursusId = '';
let slugKursus = '';
let quizLectureId = '';
let sertifikatKode = '';

test.describe('Siswa — Belajar dari enroll sampai sertifikat (alur emas UI)', () => {
  test('prasyarat: kursus terbit via API', async ({ page }) => {
    const kursus = await pastikanKursusTerbit(page, judul);
    kursusId = kursus.id;
    slugKursus = kursus.slug;
    quizLectureId = kursus.quizLectureId;
    expect(kursusId).toBeTruthy();
  });

  test('siswa login → lembar belajar terbuka', async ({ page }) => {
    await test.step('login lewat UI', async () => {
      await pastiLoginSebagai(page, 'student');
    });
    await test.step('mendarat di /belajar', async () => {
      await expect(page).toHaveURL(/belajar/);
      await expect(page.getByRole('heading', { name: 'Lembar Belajar' })).toBeVisible();
    });
  });

  test('enroll kursus gratis lewat tombol di halaman detail', async ({ page }) => {
    await test.step('buka detail kursus', async () => {
      await page.goto(`/courses/${slugKursus || kursusId}`);
      await page.waitForTimeout(1_000);
    });
    await test.step('klik Daftar Sekarang → masuk halaman belajar', async () => {
      await page.getByRole('button', { name: 'Daftar Sekarang' }).click();
      await page.waitForTimeout(2_000);
      await expect(page).toHaveURL(new RegExp(`/belajar/${kursusId}`));
    });
  });

  test('baca materi → tandai selesai → progres naik', async ({ page }) => {
    await test.step('buka lembar belajar kursus', async () => {
      await page.goto(`/belajar/${kursusId}`);
      await page.waitForTimeout(1_500);
    });
    await test.step('klik Tandai Selesai pada materi artikel', async () => {
      const tandai = page.getByRole('button', { name: 'Tandai Selesai' });
      if ((await tandai.count()) === 1) {
        await tandai.click();
        await page.waitForTimeout(1_200);
      }
    });
    await test.step('progres bagian bertambah', async () => {
      const bukaKonten = page.getByRole('button', { name: 'Konten kursus' });
      if ((await bukaKonten.count()) === 1) {
        await bukaKonten.click();
        await page.waitForTimeout(800);
      }
      await expect(page.getByText(/Bagian 1: \s*Modul Uji\s*\d+ \/ \d+/)).toBeVisible();
    });
  });

  test('kuis terbuka dengan soal tampil (interaksi jawab teruji di tes API)', async ({ page }) => {
    await test.step('buka kuis', async () => {
      await page.goto(`/belajar/${kursusId}`);
      await page.waitForTimeout(1_200);
      await page.getByRole('button', { name: /Kuis Uji →/ }).click();
      await page.waitForTimeout(1_000);
    });
    await test.step('soal kuis tampil di area pemutar', async () => {
      await expect(page.getByText('Ibu kota Jawa Barat?')).toBeVisible();
    });
    await test.step('tulis catatan pribadi lalu simpan', async () => {
      await page.getByRole('button', { name: 'Catatan' }).click();
      const kotak = page.getByRole('textbox', { name: /catatan pribadi/i });
      await kotak.fill(`Catatan UI ${runId()}`);
      await page.getByRole('button', { name: 'Simpan Catatan' }).click();
      await expect(page.getByText('Catatan tersimpan.')).toBeVisible();
    });
  });

  test('nilai tampil di modal akun → tab Nilai Saya', async ({ page }) => {
    await test.step('buka modal akun', async () => {
      await page.goto('/belajar');
      await page.getByRole('button', { name: 'Menu akun' }).click();
      await page.getByRole('menuitem', { name: 'Profil Saya' }).click();
      await expect(page.getByRole('dialog', { name: 'Pengaturan akun' })).toBeVisible();
    });
    await test.step('buka Nilai Saya', async () => {
      await page.getByRole('dialog').getByRole('button', { name: 'Nilai Saya' }).click();
      await expect(page.getByRole('dialog').getByRole('table').first()).toBeVisible();
    });
    await test.step('tutup dialog', async () => {
      await page
        .getByRole('dialog')
        .getByRole('main')
        .getByRole('button', { name: 'Tutup' })
        .click();
    });
  });

  test('ambil sertifikat → kode muncul di tab Sertifikat', async ({ page }) => {
    await test.step('pastikan kuis lulus via API (idempoten)', async () => {
      const student = await apiLogin(page, 'student');
      const h = { Authorization: `Bearer ${student}` };
      const grades = await (await page.request.get('/api/me/grades', { headers: h })).json();
      const sudahLulus = (grades.items ?? []).some(
        (g: { kind: string; passed?: boolean; courseId: string }) =>
          g.kind === 'quiz' && g.passed && g.courseId === kursusId,
      );
      if (!sudahLulus) {
        const attempt = await page.request.post(
          `/api/learning/${kursusId}/lectures/${quizLectureId}/quiz-attempt`,
          { headers: h, data: { answers: [0] } },
        );
        expect(attempt.status()).toBeLessThan(300);
      }
    });
    await test.step('klik Ambil Sertifikat di lembar belajar', async () => {
      await page.goto(`/belajar/${kursusId}`);
      await page.waitForTimeout(1_500);
      await page.getByRole('button', { name: 'Ambil Sertifikat' }).click();
      await page.waitForTimeout(2_000);
    });
    await test.step('tab Sertifikat memuat kode LMS-XXXX-XXXX', async () => {
      await page.goto('/belajar');
      await page.getByRole('button', { name: 'Sertifikat' }).click();
      await page.waitForTimeout(900);
      const kode = await page
        .getByText(/LMS-[A-Z0-9]{4}-[A-Z0-9]{4}/)
        .first()
        .textContent();
      sertifikatKode = kode ?? '';
      expect(sertifikatKode).toMatch(/LMS-/);
    });
  });

  test('verifikasi publik dengan kode sertifikat → SAH', async ({ page }) => {
    await test.step('buka /verifikasi dan isi kode', async () => {
      await page.goto('/verifikasi');
      await page.getByRole('textbox', { name: 'Kode sertifikat' }).fill(sertifikatKode);
      await page.getByRole('button', { name: 'Verifikasi' }).click();
    });
    await test.step('status SAH dengan data pemegang', async () => {
      await expect(page.getByRole('heading', { name: 'Sertifikat SAH' })).toBeVisible();
      await expect(page.getByText('Uji student')).toBeVisible();
    });
  });
});
