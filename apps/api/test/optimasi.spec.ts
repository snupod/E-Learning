import { test, expect } from '@playwright/test';
import {
  loginAs,
  auth,
  ensureKursusTerbit,
  ensureKategori,
  ensureKursusDraft,
  runId,
} from './support/api';

test.describe('Optimasi — pengumuman, diskusi, dan isolasi notifikasi', () => {
  test('pengumuman hanya dapat dibuat mentor; peserta menerima dan menandai notifikasi miliknya', async ({
    request,
  }) => {
    const mentor = await loginAs(request, 'mentor');
    const student = await loginAs(request, 'student');
    const admin = await loginAs(request, 'admin');
    const course = await ensureKursusTerbit(
      request,
      `Kursus Sistem Uji ${runId()}`,
    );
    const enrolled = await request.post('/api/enrollments', {
      headers: auth(student),
      data: { courseId: course.id },
    });
    expect([200, 201, 409]).toContain(enrolled.status());
    const title = `Pengumuman ${runId()}`;
    const denied = await request.post(
      `/api/mentor/courses/${course.id}/announcements`,
      {
        headers: auth(student),
        data: { title, body: 'Materi baru telah tersedia.' },
      },
    );
    expect(denied.status()).toBe(403);
    const created = await request.post(
      `/api/mentor/courses/${course.id}/announcements`,
      {
        headers: auth(mentor),
        data: { title, body: 'Materi baru telah tersedia.' },
      },
    );
    expect(created.status()).toBe(201);
    const announcements = await request.get(
      `/api/courses/${course.id}/announcements`,
      { headers: auth(student) },
    );
    expect(
      (await announcements.json()).items.some(
        (a: { title: string }) => a.title === title,
      ),
    ).toBe(true);
    const notifications = await request.get('/api/notifications', {
      headers: auth(student),
    });
    const notification = (await notifications.json()).items.find(
      (n: { body: string }) => n.body === title,
    );
    expect(notification).toBeTruthy();
    // Even administrators cannot modify a notification belonging to another account.
    await request.patch(`/api/notifications/${notification.id}/read`, {
      headers: auth(admin),
    });
    const before = await request.get('/api/notifications?unreadOnly=true', {
      headers: auth(student),
    });
    expect(
      (await before.json()).items.some(
        (n: { id: string }) => n.id === notification.id,
      ),
    ).toBe(true);
    expect(
      (
        await request.patch(`/api/notifications/${notification.id}/read`, {
          headers: auth(student),
        })
      ).ok(),
    ).toBe(true);
    const after = await request.get('/api/notifications?unreadOnly=true', {
      headers: auth(student),
    });
    expect(
      (await after.json()).items.some(
        (n: { id: string }) => n.id === notification.id,
      ),
    ).toBe(false);
  });

  test('peserta tanpa enrollment ditolak membaca pengumuman dan diskusi', async ({
    request,
  }) => {
    const student = await loginAs(request, 'student');
    const category = await ensureKategori(request, 'Kategori Akses Optimasi');
    const course = await ensureKursusDraft(
      request,
      `Kursus Konten Uji ${runId()}`,
      category.id,
    );
    for (const path of [
      `/api/courses/${course.id}/announcements`,
      `/api/discussions/course/${course.id}`,
    ]) {
      expect(
        (await request.get(path, { headers: auth(student) })).status(),
      ).toBe(403);
    }
  });

  test('diskusi dan balasan mentor tersimpan; input kosong ditolak', async ({
    request,
  }) => {
    const student = await loginAs(request, 'student');
    const mentor = await loginAs(request, 'mentor');
    const course = await ensureKursusTerbit(
      request,
      `Kursus Sistem Uji ${runId()}`,
    );
    await request.post('/api/enrollments', {
      headers: auth(student),
      data: { courseId: course.id },
    });
    expect(
      (
        await request.post(`/api/discussions/course/${course.id}`, {
          headers: auth(student),
          data: { body: '' },
        })
      ).status(),
    ).toBe(400);
    const created = await request.post(`/api/discussions/course/${course.id}`, {
      headers: auth(student),
      data: { body: 'Bagaimana cara menerapkan materi ini?' },
    });
    expect(created.status()).toBe(201);
    const { item } = await created.json();
    const reply = await request.post(
      `/api/discussions/thread/${item.id}/replies`,
      {
        headers: auth(mentor),
        data: { body: 'Mulai dari studi kasus pada materi pertama.' },
      },
    );
    expect(reply.status()).toBe(201);
    const list = await request.get(`/api/discussions/course/${course.id}`, {
      headers: auth(student),
    });
    const thread = (await list.json()).items.find(
      (t: { id: string }) => t.id === item.id,
    );
    expect(
      thread.replies.some(
        (r: { body: string }) =>
          r.body === 'Mulai dari studi kasus pada materi pertama.',
      ),
    ).toBe(true);
  });
});
